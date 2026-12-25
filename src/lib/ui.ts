export function friendlyError(error: unknown, fallback: string): string {
  if (error instanceof Error && /permission|unauthorized|forbidden/i.test(error.message)) {
    return 'Nemate dozvolu za ovu radnju.';
  }
  return fallback;
}
