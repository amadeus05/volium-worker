export const SignalDirection = {
  Long: "long",
  Short: "short",
  Neutral: "neutral",
} as const;

export type SignalDirection = (typeof SignalDirection)[keyof typeof SignalDirection];
