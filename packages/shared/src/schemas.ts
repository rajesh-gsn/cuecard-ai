import { z } from 'zod';

export const LensSchema = z.enum(['travel', 'kitchen', 'receipt']);
export type Lens = z.infer<typeof LensSchema>;

export const BaseActionNodeSchema = z.object({
  id: z.string().min(1),
  lens: LensSchema,
  emoji: z.string().optional(),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  timestampLabel: z.string().min(1),
  confidence: z.number().min(0).max(1),
  ocrText: z.string().optional(),
});

export const PlaceStatusSchema = z.enum(['OPEN_NOW', 'CLOSED', 'UNVERIFIED']);
export type PlaceStatus = z.infer<typeof PlaceStatusSchema>;

export const TravelCardSchema = BaseActionNodeSchema.extend({
  lens: z.literal('travel'),
  placeName: z.string().min(1),
  address: z.string().optional(),
  status: PlaceStatusSchema,
  rating: z.number().min(0).max(5).optional(),
  driveMinutes: z.number().nonnegative().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  stopOrder: z.number().int().positive(),
  hypeWarning: z.string().optional(),
  mapsPlaceId: z.string().optional(),
});
export type TravelCard = z.infer<typeof TravelCardSchema>;

export const GroceryIngredientSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  quantity: z.string().min(1),
  aisle: z.string().default('Pantry'),
});
export type GroceryIngredient = z.infer<typeof GroceryIngredientSchema>;

export const KitchenCardSchema = BaseActionNodeSchema.extend({
  lens: z.literal('kitchen'),
  dishName: z.string().min(1),
  servings: z.number().int().positive().default(2),
  ingredients: z.array(GroceryIngredientSchema),
  steps: z.array(z.string().min(1)),
  timerSeconds: z.number().int().positive().optional(),
  timerLabel: z.string().optional(),
});
export type KitchenCard = z.infer<typeof KitchenCardSchema>;

export const ClaimVerdictSchema = z.enum(['VERIFIED', 'NUANCED', 'DISPUTED']);
export type ClaimVerdict = z.infer<typeof ClaimVerdictSchema>;

export const CitationSourceSchema = z.object({
  title: z.string().min(1),
  publisher: z.string().min(1),
  url: z.string().url(),
});
export type CitationSource = z.infer<typeof CitationSourceSchema>;

export const ReceiptCardSchema = BaseActionNodeSchema.extend({
  lens: z.literal('receipt'),
  claim: z.string().min(1),
  verdict: ClaimVerdictSchema,
  summary: z.string().min(1),
  sources: z.array(CitationSourceSchema).min(1),
});
export type ReceiptCard = z.infer<typeof ReceiptCardSchema>;

export const CueCardSchema = z.discriminatedUnion('lens', [
  TravelCardSchema,
  KitchenCardSchema,
  ReceiptCardSchema,
]);
export type CueCard = z.infer<typeof CueCardSchema>;

export const CueTimelineSchema = z.object({
  videoId: z.string().min(1),
  videoUrl: z.string().url(),
  videoTitle: z.string().min(1),
  channelName: z.string().min(1),
  durationSec: z.number().positive(),
  mode: z.enum(['demo', 'live']),
  analysisMethod: z.enum(['summary', 'transcript', 'video_ocr', 'demo']).optional(),
  videoSummary: z.string().optional(),
  cacheHit: z.boolean(),
  latencyMs: z.number().nonnegative(),
  generatedAt: z.string(),
  fallbackReason: z.string().optional(),
  /** Set when only a slice of the video was analyzed; card times stay absolute. */
  window: z
    .object({ startSec: z.number().nonnegative(), endSec: z.number().positive() })
    .optional(),
  cards: z.array(CueCardSchema),
});
export type CueTimeline = z.infer<typeof CueTimelineSchema>;

export const AnalyzeRequestSchema = z.object({
  url: z.string().min(1),
  forceRefresh: z.boolean().optional().default(false),
  deepScan: z.boolean().optional().default(false),
  /** Analyze only [startSec, startSec + windowSec] of the video (live mode). */
  startSec: z.number().int().nonnegative().optional(),
  windowSec: z.number().int().min(30).max(600).optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const QuickCommerceProviderSchema = z.enum(['zepto', 'blinkit', 'swiggy_instamart']);
export type QuickCommerceProviderType = z.infer<typeof QuickCommerceProviderSchema>;

export const DispatchTargetSchema = z.enum([
  'maps_route',
  'grocery_tasks',
  'calendar_ics',
  'commerce_cart',
]);
export type DispatchTarget = z.infer<typeof DispatchTargetSchema>;

export const DispatchRequestSchema = z.object({
  videoId: z.string().min(1),
  target: DispatchTargetSchema,
  cardIds: z.array(z.string()).optional(),
  provider: QuickCommerceProviderSchema.optional(),
  startTimeIso: z.string().optional(),
});
export type DispatchRequest = z.infer<typeof DispatchRequestSchema>;

export const McpToolCallSchema = z.object({
  server: z.string(),
  tool: z.string(),
  arguments: z.record(z.unknown()),
  status: z.enum(['executed', 'staged_for_mcp_bus']),
});
export type McpToolCall = z.infer<typeof McpToolCallSchema>;

export const DispatchResultSchema = z.object({
  target: DispatchTargetSchema,
  summary: z.string(),
  primaryUrl: z.string().optional(),
  filename: z.string().optional(),
  mimeType: z.string().optional(),
  content: z.string(),
  mcpToolCall: McpToolCallSchema,
});
export type DispatchResult = z.infer<typeof DispatchResultSchema>;

export const AskRequestSchema = z.object({
  videoId: z.string().min(1),
  question: z.string().min(1).max(500),
});
export type AskRequest = z.infer<typeof AskRequestSchema>;

export const AskCitationSchema = z.object({
  cardId: z.string(),
  title: z.string(),
  lens: LensSchema,
  timestampLabel: z.string(),
  startSec: z.number().nonnegative(),
});
export type AskCitation = z.infer<typeof AskCitationSchema>;

export const AskResponseSchema = z.object({
  answer: z.string(),
  mode: z.enum(['demo', 'live']),
  citations: z.array(AskCitationSchema),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;
