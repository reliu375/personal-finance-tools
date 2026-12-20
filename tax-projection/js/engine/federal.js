// Federal income tax for one year, from already-aggregated annual amounts.
// Pure function: (amounts, params, filingStatus) -> line-by-line result.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  const { num, clamp0, byStatus, bracketTax, bracketRate } = TP.util;

  /**
   * @param {object} a annual amounts:
   *   wages, medicareWages, retirementIncome, interest, ordinaryDividends, qualifiedDividends,
   *   netShortTerm, netLongTerm (after carryovers), age65 (bool),
   *   itemized: { saltPaid, mortgageInterest, charity }, overtime, tips
   */
  function computeFederal(a, p, status) {
    const brackets = byStatus(p.brackets, status);
    if (!brackets) throw new Error(`No ${p.year} brackets for filing status "${status}"`);

    const wages = num(a.wages);
    // Taxable IRA/401(k) distributions and Roth conversions: ordinary income,
    // not wages (no FICA) and not net investment income (excluded from NIIT).
    const retirementIncome = num(a.retirementIncome);
    const interest = num(a.interest);
    const ordinaryDividends = num(a.ordinaryDividends);
    const qualifiedDividends = Math.min(num(a.qualifiedDividends), ordinaryDividends);
    const netShortTerm = num(a.netShortTerm);
    const netLongTerm = num(a.netLongTerm);

    // ---- Capital gain/loss netting (Schedule D) ----
    const netCapital = netShortTerm + netLongTerm;
    const lossLimit = byStatus(p.capitalLossLimit, status);
    let capitalGainIncluded, netCapitalGain, lossCarryforward = 0, carryShort = 0, carryLong = 0;
    if (netCapital >= 0) {
      capitalGainIncluded = netCapital;
      netCapitalGain = clamp0(Math.min(netLongTerm, netCapital)); // taxed at preferential rates
    } else {
      capitalGainIncluded = -Math.min(lossLimit, -netCapital);
      netCapitalGain = 0;
      const deduction = Math.min(lossLimit, -netCapital);
      lossCarryforward = -netCapital - deduction;
      // Capital Loss Carryover Worksheet: the deduction uses up short-term loss first.
      if (netShortTerm < 0 && netLongTerm < 0) {
        carryShort = clamp0(-netShortTerm - deduction);
        carryLong = -netLongTerm - clamp0(deduction + netShortTerm);
      } else if (netShortTerm < 0) {
        carryShort = lossCarryforward;
      } else {
        carryLong = lossCarryforward;
      }
    }

    const agi = wages + retirementIncome + interest + ordinaryDividends + capitalGainIncluded;
    const magi = agi; // no foreign exclusions modeled

    // ---- Below-AGI deductions from OBBBA (2025-2028) ----
    const sd = p.seniorDeduction;
    const senior = a.age65 ? clamp0(sd.amount - sd.rate * clamp0(magi - byStatus(sd.phaseOutStart, status))) : 0;
    const otp = p.overtimeDeduction;
    const overtime = Math.min(num(a.overtime), clamp0(byStatus(otp.max, status) - otp.rate * clamp0(magi - byStatus(otp.phaseOutStart, status))));
    const tp = p.tipsDeduction;
    const tips = Math.min(num(a.tips), clamp0(byStatus(tp.max, status) - tp.rate * clamp0(magi - byStatus(tp.phaseOutStart, status))));
    const otherDeductions = senior + overtime + tips;

    // ---- Standard vs itemized ----
    const it = a.itemized || {};
    const charity = num(it.charity);
    const standard = byStatus(p.standardDeduction, status) + (a.age65 ? byStatus(p.additionalStdDeduction65, status) : 0);
    const nonItemizerCharity = Math.min(charity, byStatus(p.charitable.nonItemizerMax, status));

    const s = p.salt;
    const saltCap = Math.max(byStatus(s.floor, status), byStatus(s.cap, status) - s.phaseDownRate * clamp0(magi - byStatus(s.phaseDownStart, status)));
    const salt = Math.min(num(it.saltPaid), saltCap);
    const charityItemized = clamp0(charity - p.charitable.itemizedAgiFloorPct * agi);
    const itemizedBeforeLimit = salt + num(it.mortgageInterest) + charityItemized;
    // 2/37 limitation for filers in the top bracket
    const top = brackets[brackets.length - 1][0];
    const tiBeforeLimit = clamp0(agi - itemizedBeforeLimit - otherDeductions);
    const itemizedReduction = p.itemizedLimitation.fraction * Math.min(itemizedBeforeLimit, clamp0(tiBeforeLimit + itemizedBeforeLimit - top));
    const itemized = itemizedBeforeLimit - itemizedReduction;

    const useItemized = itemized > standard + nonItemizerCharity;
    const deduction = useItemized ? itemized : standard;
    const charityForStandard = useItemized ? 0 : nonItemizerCharity;

    const taxableIncome = clamp0(agi - deduction - charityForStandard - otherDeductions);

    // ---- Income tax with qualified dividends / LTCG stacked on top ----
    const preferential = Math.min(taxableIncome, qualifiedDividends + netCapitalGain);
    const ordinaryTaxable = taxableIncome - preferential;
    const ordinaryTax = bracketTax(ordinaryTaxable, brackets);
    const lt = byStatus(p.ltcg, status);
    const at0 = Math.min(preferential, clamp0(lt.zeroMax - ordinaryTaxable));
    const at15 = Math.min(preferential - at0, clamp0(lt.fifteenMax - ordinaryTaxable - at0));
    const at20 = preferential - at0 - at15;
    const preferentialTax = 0.15 * at15 + 0.20 * at20;
    const incomeTax = ordinaryTax + preferentialTax;

    // ---- Additional Medicare Tax (Form 8959) and NIIT (Form 8960) ----
    const additionalMedicare = p.medicare.additionalRate * clamp0(num(a.medicareWages) - byStatus(p.medicare.additionalThreshold, status));
    const netInvestmentIncome = clamp0(interest + ordinaryDividends + capitalGainIncluded);
    const niit = p.niit.rate * Math.min(netInvestmentIncome, clamp0(magi - byStatus(p.niit.threshold, status)));

    const totalTax = incomeTax + additionalMedicare + niit;

    return {
      wages, retirementIncome, interest, ordinaryDividends, qualifiedDividends,
      netShortTerm, netLongTerm, capitalGainIncluded, netCapitalGain, lossCarryforward,
      lossCarryforwardShortTerm: carryShort, lossCarryforwardLongTerm: carryLong,
      agi, magi,
      standard, itemized, itemizedBeforeLimit, itemizedReduction, salt, saltCap, charityItemized,
      useItemized, deduction, charityForStandard,
      senior, overtime, tips,
      taxableIncome, ordinaryTaxable, preferential, at0, at15, at20,
      ordinaryTax, preferentialTax, incomeTax,
      ordinaryBracketRate: bracketRate(ordinaryTaxable, brackets),
      additionalMedicare, netInvestmentIncome, niit,
      totalTax,
    };
  }

  TP.computeFederal = computeFederal;
})(globalThis);
