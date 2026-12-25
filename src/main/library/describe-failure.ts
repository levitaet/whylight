/** Why a PDF could not be read, in words for the user. */
export function describeFailure(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'PasswordException') return 'This PDF is protected by a password.'
    if (/invalid pdf/i.test(error.message)) return 'This file is not a readable PDF.'
    return error.message
  }
  return String(error)
}
