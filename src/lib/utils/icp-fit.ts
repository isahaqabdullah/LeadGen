export function rankFromIcpFitScore(score: number) {
  if (score >= 85) return "EXCELLENT";
  if (score >= 70) return "STRONG";
  if (score >= 50) return "MODERATE";
  if (score >= 30) return "WEAK";
  return "POOR";
}

export function icpFitRankLabel(rank: string) {
  return rank.replaceAll("_", " ");
}
