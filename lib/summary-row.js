// Recognize explicit report footer labels without treating ordinary device names as totals.
export function isSummaryLabel(value) {
  const label = String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return /^(?:(?:grand\s+)?total(?:\s+(?:print(?:ed)?\s+pages?|pages?|usage|charges?|amount|invoice|summary))?|subtotal|sub total|summary|start date\s*:|end date\s*:)$/.test(label);
}
