export function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

export function isPersonalEmail(email: string, personalDomains: string[]): boolean {
  return personalDomains.includes(emailDomain(email));
}
