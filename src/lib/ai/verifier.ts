import type {
  FinancialBriefPayload,
  GroundingAudit,
  QaPayload,
} from "./schemas";

const EM_DASH_RE = /\s*\u2014\s*/g;
const REF_TOKEN_RE = /\b(?:TXN|HB)[A-Z0-9]+\b/g;

export function normalizeInstitutionalText(text: string): string {
  return text.replace(EM_DASH_RE, ", ").replace(/\s{2,}/g, " ").trim();
}

export function extractRefTokens(text: string): string[] {
  const matches = text.match(REF_TOKEN_RE);
  if (!matches) {
    return [];
  }
  return Array.from(new Set(matches.map((token) => token.toUpperCase())));
}

function filterRefs(
  refs: string[],
  validRefs: Set<string>,
  verifiedSet: Set<string>,
  removedSet: Set<string>
): string[] {
  const kept: string[] = [];
  for (const rawRef of refs) {
    const normalized = rawRef.trim().toUpperCase();
    if (!normalized) {
      continue;
    }
    if (validRefs.has(normalized)) {
      if (!kept.includes(normalized)) {
        kept.push(normalized);
      }
      verifiedSet.add(normalized);
    } else {
      removedSet.add(normalized);
    }
  }
  return kept;
}

function scanProseRefs(
  text: string,
  validRefs: Set<string>,
  verifiedSet: Set<string>,
  removedSet: Set<string>
): void {
  for (const token of extractRefTokens(text)) {
    if (validRefs.has(token)) {
      verifiedSet.add(token);
    } else {
      removedSet.add(token);
    }
  }
}

function buildAudit(
  verifiedSet: Set<string>,
  removedSet: Set<string>,
  fullRefToEmailId: Record<string, string>
): GroundingAudit {
  const verifiedRefs = Array.from(verifiedSet).sort();
  const unverifiedRefsRemoved = Array.from(removedSet).sort();
  const refToEmailId: Record<string, string> = {};

  for (const ref of verifiedRefs) {
    if (fullRefToEmailId[ref]) {
      refToEmailId[ref] = fullRefToEmailId[ref];
    }
  }

  return {
    grounded: unverifiedRefsRemoved.length === 0,
    verifiedRefsCount: verifiedRefs.length,
    verifiedRefs,
    unverifiedRefsRemoved,
    refToEmailId,
  };
}

export function verifyBriefGrounding(
  rawBrief: FinancialBriefPayload,
  validRefs: Set<string>,
  fullRefToEmailId: Record<string, string>
): { brief: FinancialBriefPayload; grounding: GroundingAudit } {
  const verifiedSet = new Set<string>();
  const removedSet = new Set<string>();

  const executiveSummary = normalizeInstitutionalText(rawBrief.executiveSummary);
  scanProseRefs(executiveSummary, validRefs, verifiedSet, removedSet);

  const liquidityNarrative = normalizeInstitutionalText(
    rawBrief.liquidityAssessment.narrative
  );
  scanProseRefs(liquidityNarrative, validRefs, verifiedSet, removedSet);
  const liquidityRefs = filterRefs(
    rawBrief.liquidityAssessment.citedRefs,
    validRefs,
    verifiedSet,
    removedSet
  );

  const trendNarrative = normalizeInstitutionalText(
    rawBrief.cashFlowTrendInterpretation.narrative
  );
  scanProseRefs(trendNarrative, validRefs, verifiedSet, removedSet);
  const keyDrivers = rawBrief.cashFlowTrendInterpretation.keyDrivers.map((driver) => {
    const title = normalizeInstitutionalText(driver.title);
    const detail = normalizeInstitutionalText(driver.detail);
    scanProseRefs(detail, validRefs, verifiedSet, removedSet);
    return {
      title,
      detail,
      citedRefs: filterRefs(driver.citedRefs, validRefs, verifiedSet, removedSet),
    };
  });

  const unusualActivitiesAndRisks = rawBrief.unusualActivitiesAndRisks.map((risk) => {
    const title = normalizeInstitutionalText(risk.title);
    const commercialImpact = normalizeInstitutionalText(risk.commercialImpact);
    scanProseRefs(commercialImpact, validRefs, verifiedSet, removedSet);
    return {
      title,
      commercialImpact,
      severity: risk.severity,
      citedRefs: filterRefs(risk.citedRefs, validRefs, verifiedSet, removedSet),
    };
  });

  const actionableRecommendations = rawBrief.actionableRecommendations.map((rec) => {
    const action = normalizeInstitutionalText(rec.action);
    const rationale = normalizeInstitutionalText(rec.rationale);
    scanProseRefs(`${action} ${rationale}`, validRefs, verifiedSet, removedSet);
    return {
      priority: rec.priority,
      action,
      rationale,
      citedRefs: filterRefs(rec.citedRefs, validRefs, verifiedSet, removedSet),
    };
  });

  const dataLimitationsNote = normalizeInstitutionalText(
    rawBrief.dataLimitationsNote
  );
  scanProseRefs(dataLimitationsNote, validRefs, verifiedSet, removedSet);

  return {
    brief: {
      executiveSummary,
      liquidityAssessment: {
        statusLabel: rawBrief.liquidityAssessment.statusLabel,
        narrative: liquidityNarrative,
        citedRefs: liquidityRefs,
      },
      cashFlowTrendInterpretation: {
        narrative: trendNarrative,
        keyDrivers,
      },
      unusualActivitiesAndRisks,
      actionableRecommendations,
      dataLimitationsNote,
    },
    grounding: buildAudit(verifiedSet, removedSet, fullRefToEmailId),
  };
}

export function verifyQaGrounding(
  rawQa: QaPayload,
  validRefs: Set<string>,
  fullRefToEmailId: Record<string, string>
): { qa: QaPayload; grounding: GroundingAudit } {
  const verifiedSet = new Set<string>();
  const removedSet = new Set<string>();

  const answer = normalizeInstitutionalText(rawQa.answer);
  scanProseRefs(answer, validRefs, verifiedSet, removedSet);

  const caveats = rawQa.caveats
    ? normalizeInstitutionalText(rawQa.caveats)
    : null;
  if (caveats) {
    scanProseRefs(caveats, validRefs, verifiedSet, removedSet);
  }

  const supportingEvidence = rawQa.supportingEvidence
    .map((item) => {
      const normalizedRef = item.ref.trim().toUpperCase();
      if (!validRefs.has(normalizedRef)) {
        if (normalizedRef) {
          removedSet.add(normalizedRef);
        }
        return null;
      }
      verifiedSet.add(normalizedRef);
      return {
        ref: normalizedRef,
        dateWat: normalizeInstitutionalText(item.dateWat),
        amountNgn: normalizeInstitutionalText(item.amountNgn),
        company: normalizeInstitutionalText(item.company),
        relevance: normalizeInstitutionalText(item.relevance),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return {
    qa: {
      answer,
      supportingEvidence,
      insufficientData: rawQa.insufficientData,
      caveats,
    },
    grounding: buildAudit(verifiedSet, removedSet, fullRefToEmailId),
  };
}
