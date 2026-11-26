export function requiredTextError(value: string, fieldLabel: string): string | null {
  return value.trim().length > 0 ? null : `${fieldLabel} is required.`
}
