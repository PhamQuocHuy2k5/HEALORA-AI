export function toPublicPayment(payment) {
  const fields = ['id', 'planId', 'amount', 'currency', 'status', 'type', 'paymentGateway', 'createdAt', 'completedAt']
  return Object.fromEntries(fields.filter(key => payment[key] !== undefined).map(key => [key, payment[key]]))
}
