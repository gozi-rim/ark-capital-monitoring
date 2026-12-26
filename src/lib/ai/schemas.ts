import { z } from "zod";

export const citedItemSchema = z.object({
  title: z.string().min(2),
  detail: z.string().min(5),
  citedRefs: z.array(z.string()).default([]),
});

export const unusualActivitySchema = z.object({
  title: z.string().min(2),
  commercialImpact: z.string().min(5),
  severity: z.enum(["high", "medium", "low"]),
  citedRefs: z.array(z.string()).default([]),
});

export const recommendationSchema = z.object({
  priority: z.enum(["immediate", "short_term", "monitoring"]),
  action: z.string().min(5),
  rationale: z.string().min(5),
  citedRefs: z.array(z.string()).default([]),
});

export const financialBriefResponseSchema = z.object({
  executiveSummary: z.string().min(20),
  liquidityAssessment: z.object({
    statusLabel: z.enum(["Healthy", "Watch", "Elevated Risk"]),
    narrative: z.string().min(10),
    citedRefs: z.array(z.string()).default([]),
  }),
  cashFlowTrendInterpretation: z.object({
    narrative: z.string().min(10),
    keyDrivers: z.array(citedItemSchema).min(1).max(10),
  }),
  unusualActivitiesAndRisks: z.array(unusualActivitySchema).max(12),
  actionableRecommendations: z.array(recommendationSchema).min(1).max(10),
  dataLimitationsNote: z.string().min(5),
});

export type FinancialBriefPayload = z.infer<typeof financialBriefResponseSchema>;

export const qaEvidenceSchema = z.object({
  ref: z.string().min(2),
  dateWat: z.string(),
  amountNgn: z.string(),
  company: z.string(),
  relevance: z.string(),
});

export const qaResponseSchema = z.object({
  answer: z.string().min(5),
  supportingEvidence: z.array(qaEvidenceSchema).max(25).default([]),
  insufficientData: z.boolean().default(false),
  caveats: z
    .string()
    .nullable()
    .optional()
    .transform((val) => val ?? null),
});

export type QaPayload = z.infer<typeof qaResponseSchema>;

export interface GroundingAudit {
  grounded: boolean;
  verifiedRefsCount: number;
  verifiedRefs: string[];
  unverifiedRefsRemoved: string[];
  refToEmailId: Record<string, string>;
}

export interface VerifiedFinancialBrief {
  brief: FinancialBriefPayload;
  grounding: GroundingAudit;
  modelName: string;
  generatedAt: string;
  cached: boolean;
  scope: string;
  dataFingerprint: string;
}

export interface VerifiedQaResponse {
  qa: QaPayload;
  grounding: GroundingAudit;
  modelName: string;
  generatedAt: string;
  scope: string;
}
