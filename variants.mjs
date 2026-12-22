export const defaultVariant = 'holdem'

export const variants = Object.freeze({
  holdem: Object.freeze({ id: 'holdem', name: "No Limit Texas Hold’em", short: "Hold’em", holeCount: 2, rulesVersion: 1 }),
  omaha: Object.freeze({ id: 'omaha', name: 'No Limit Omaha', short: 'Omaha', holeCount: 4, rulesVersion: 2 })
})

export function variantFor(id, rulesVersion) {
  const key = id ?? (rulesVersion === variants.holdem.rulesVersion ? defaultVariant : undefined)
  if (!Object.hasOwn(variants, key) || (rulesVersion !== undefined && variants[key].rulesVersion !== rulesVersion)) {
    throw new RangeError('Unsupported poker variant or rules version.')
  }
  return variants[key]
}
