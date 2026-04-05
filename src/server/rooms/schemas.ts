import { z } from "zod";

export const createRoomSchema = z.object({
  displayName: z.string().trim().min(1).max(40),
});

export const joinRoomSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4)
    .max(12)
    .transform((value) => value.toUpperCase()),
  displayName: z.string().trim().min(1).max(40),
});

export const drawCardSchema = z.object({
  playerId: z.string().trim().min(1),
  source: z.enum(["deck", "discard"]).default("deck"),
});

export const discardCardSchema = z.object({
  playerId: z.string().trim().min(1),
  cardId: z.string().trim().min(1),
});

export const playMeldSchema = z.object({
  playerId: z.string().trim().min(1),
  cardIds: z.array(z.string().trim().min(1)).min(1),
  targetRank: z.string().trim().min(1).max(16).optional(),
});

export const undoLastMeldSchema = z.object({
  playerId: z.string().trim().min(1),
});

export const undoDiscardPickupSchema = z.object({
  playerId: z.string().trim().min(1),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
export type DrawCardInput = z.infer<typeof drawCardSchema>;
export type DiscardCardInput = z.infer<typeof discardCardSchema>;
export type PlayMeldInput = z.infer<typeof playMeldSchema>;
export type UndoLastMeldInput = z.infer<typeof undoLastMeldSchema>;
export type UndoDiscardPickupInput = z.infer<typeof undoDiscardPickupSchema>;
