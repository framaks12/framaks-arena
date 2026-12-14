export type MembershipTier = "gold" | "silver" | "bronze" | "free" | "non_member";
export type PlayerType = "paid_member" | "free_member" | "walk_in";
export type UserRole =
  | "member"
  | "pool_attendant"
  | "super_admin"
  | "tournament_manager"
  | "accountant"
  | "branch_manager";

export const PRIORITY_RANK: Record<MembershipTier, number> = {
  gold: 1,
  silver: 2,
  bronze: 3,
  free: 4,
  non_member: 5,
};

export const PRIORITY_LABEL: Record<MembershipTier, string> = {
  gold: "Priority 1 — Gold",
  silver: "Priority 2 — Silver",
  bronze: "Priority 3 — Bronze",
  free: "Standard — Free Member",
  non_member: "Guest — Non-Member",
};

export const WALK_IN_GAME_PRICE_KSH = 30;
export const POINTS_PER_COMPLETED_GAME = 1;
export const POINTS_FOR_FREE_GAME = 30;

export function normalizeKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9) {
    return `254${digits}`;
  }
  return null;
}

export function formatKsh(amount: number): string {
  return `KSh ${Number(amount || 0).toLocaleString("en-KE")}`;
}

export function generateHourlySlots(openTime = "10:00", closeTime = "23:00"): { start: string; end: string; label: string }[] {
  const startHour = parseInt(openTime.split(":")[0] || "10", 10);
  const endHour = parseInt(closeTime.split(":")[0] || "23", 10);
  const slots: { start: string; end: string; label: string }[] = [];
  for (let h = startHour; h < endHour; h++) {
    const s = `${String(h).padStart(2, "0")}:00`;
    const e = `${String(h + 1).padStart(2, "0")}:00`;
    slots.push({
      start: s,
      end: e,
      label: `${formatHour12(h)} – ${formatHour12(h + 1)}`,
    });
  }
  return slots;
}

export function formatHour12(hour24: number): string {
  if (hour24 === 0 || hour24 === 24) return "12:00 AM";
  if (hour24 === 12) return "12:00 PM";
  return hour24 > 12 ? `${hour24 - 12}:00 PM` : `${hour24}:00 AM`;
}

export interface GamePlayerInput {
  type: PlayerType;
  userId?: string | null;
  hasActiveCredits: boolean;
  redeemFreeGame?: boolean;
  availablePoints?: number;
}

export interface GameSettlement {
  creditsDeducted: number;
  cashKsh: number;
  pointsAwarded: number;
  pointsRedeemed: number;
  effectiveType: PlayerType;
}

/**
 * Server-side settlement calculation matching Sections 4, 5, and 8:
 * - Paid member with active credits: 1 credit deducted, KSh 0 cash, +1 loyalty point.
 * - Registered free member (or expired/zero-credit paid member): KSh 30 (or 30 points redemption), +1 loyalty point.
 * - Unregistered walk-in: KSh 30 cash, 0 loyalty points.
 * - Points are awarded for EVERY verified completed game to any registered player,
 *   whether paid individually or via subscription credits.
 */
export function calculatePlayerSettlement(
  input: GamePlayerInput,
  walkInPrice = WALK_IN_GAME_PRICE_KSH,
  pointsPerGame = POINTS_PER_COMPLETED_GAME,
  pointsForFreeGame = POINTS_FOR_FREE_GAME
): GameSettlement {
  if (input.type === "walk_in" || !input.userId) {
    return {
      creditsDeducted: 0,
      cashKsh: walkInPrice,
      pointsAwarded: 0,
      pointsRedeemed: 0,
      effectiveType: "walk_in",
    };
  }

  if (input.redeemFreeGame && (input.availablePoints ?? 0) >= pointsForFreeGame) {
    return {
      creditsDeducted: 0,
      cashKsh: 0,
      pointsAwarded: pointsPerGame,
      pointsRedeemed: pointsForFreeGame,
      effectiveType: input.type,
    };
  }

  if (input.type === "paid_member" && input.hasActiveCredits) {
    return {
      creditsDeducted: 1,
      cashKsh: 0,
      pointsAwarded: pointsPerGame,
      pointsRedeemed: 0,
      effectiveType: "paid_member",
    };
  }

  // Free member or paid member whose credits expired/ran out -> KSh 30 per game + 1 loyalty point
  return {
    creditsDeducted: 0,
    cashKsh: walkInPrice,
    pointsAwarded: pointsPerGame,
    pointsRedeemed: 0,
    effectiveType: "free_member",
  };
}

export interface GeneratedFixture {
  roundNumber: number;
  roundName: string;
  matchOrder: number;
  player1Id: string | null;
  player2Id: string | null;
  status: "scheduled" | "bye";
  winnerId: string | null;
}

export function generateFixtures(
  format: string,
  playerIds: string[]
): GeneratedFixture[] {
  if (playerIds.length < 2) return [];

  if (format === "round_robin" || format === "pool_league") {
    const list: (string | null)[] = [...playerIds];
    if (list.length % 2 === 1) list.push(null);
    const numRounds = list.length - 1;
    const half = list.length / 2;
    const fixtures: GeneratedFixture[] = [];

    for (let round = 0; round < numRounds; round++) {
      let order = 1;
      for (let i = 0; i < half; i++) {
        const p1 = list[i];
        const p2 = list[list.length - 1 - i];
        if (p1 && p2) {
          fixtures.push({
            roundNumber: round + 1,
            roundName: `Matchday ${round + 1}`,
            matchOrder: order++,
            player1Id: p1,
            player2Id: p2,
            status: "scheduled",
            winnerId: null,
          });
        }
      }
      // Rotate all except first
      const last = list.pop()!;
      list.splice(1, 0, last);
    }
    return fixtures;
  }

  // Single / double elimination / weekly / monthly bracket
  let bracketSize = 2;
  while (bracketSize < playerIds.length) bracketSize *= 2;
  const totalRounds = Math.log2(bracketSize);
  const fixtures: GeneratedFixture[] = [];

  const getRoundName = (roundNum: number): string => {
    const remaining = bracketSize / Math.pow(2, roundNum - 1);
    if (remaining === 2) return "Final";
    if (remaining === 4) return "Semi-Finals";
    if (remaining === 8) return "Quarter-Finals";
    return `Round of ${remaining}`;
  };

  // Round 1 seeding
  const firstRoundMatches = bracketSize / 2;
  for (let i = 0; i < firstRoundMatches; i++) {
    const p1 = playerIds[i * 2] ?? null;
    const p2 = playerIds[i * 2 + 1] ?? null;
    const isBye = Boolean(p1 && !p2);
    fixtures.push({
      roundNumber: 1,
      roundName: getRoundName(1),
      matchOrder: i + 1,
      player1Id: p1,
      player2Id: p2,
      status: isBye ? "bye" : "scheduled",
      winnerId: isBye ? p1 : null,
    });
  }

  // Subsequent placeholder rounds
  for (let r = 2; r <= totalRounds; r++) {
    const matchesInRound = bracketSize / Math.pow(2, r);
    for (let m = 1; m <= matchesInRound; m++) {
      fixtures.push({
        roundNumber: r,
        roundName: getRoundName(r),
        matchOrder: m,
        player1Id: null,
        player2Id: null,
        status: "scheduled",
        winnerId: null,
      });
    }
  }

  return fixtures;
}

export function canStaffConfirmResults(role: string, allowedRolesSetting = "super_admin,pool_attendant"): boolean {
  const allowed = allowedRolesSetting.split(",").map((r) => r.trim());
  return allowed.includes(role) || role === "super_admin";
}
