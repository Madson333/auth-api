export function formatEmail(email: string): string {
  const emailTrimmed = email.trim();
  const emailLowercase = emailTrimmed.toLowerCase();

  return emailLowercase;
}
