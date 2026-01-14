/**
 * VIC Zone → Clause registry (minimal, first version)
 *
 * Purpose:
 * - Map zone codes returned by VicPlan
 * - To their authoritative VPP clause numbers
 *
 * IMPORTANT:
 * - Clause numbers are stable
 * - Clause text is NOT stored here
 * - URLs are generated elsewhere
 */

export const VIC_ZONE_REGISTRY: Record<
  string,
  {
    clause: string;
    title: string;
  }
> = {
  C2Z: {
    clause: "32.04",
    title: "Commercial 2 Zone",
  },

  GRZ1: {
    clause: "32.08",
    title: "General Residential Zone – Schedule 1",
  },

  TRZ2: {
    clause: "36.03",
    title: "Transport Zone 2 – Principal Road Network",
  },
};
