import type { PaymentStage, ProjectOrder } from "../shared/business";

export type PaymentOrderReference = { id: string; orderId: string; stage: PaymentStage };
export type ProviderOrder = { id: string; amount: number };

// Both documents must be committed together by the store. Repeated linking
// preserves capture/refund fields written by a webhook or reconciliation.
export function linkPaymentOrder(
  order: ProjectOrder | null,
  reference: PaymentOrderReference | null,
  projectId: string,
  stage: PaymentStage,
  remote: ProviderOrder,
): ProjectOrder {
  const fail = (status: number, message: string): never => {
    throw Object.assign(new Error(message), { status });
  };
  if (!order || !order.payments[stage]) return fail(404, "Payment not found");
  if (reference && (reference.orderId !== projectId || reference.stage !== stage))
    return fail(409, "Provider order already belongs to another milestone");
  const payment = order.payments[stage]!;
  if (payment.providerOrderId && payment.providerOrderId !== remote.id)
    return fail(409, "This milestone already has a different provider order");
  if (payment.amount !== remote.amount)
    return fail(409, "Payment changed during review");
  payment.providerOrderId = remote.id;
  if (["ready", "review", "creating", "pending"].includes(payment.state))
    payment.state = "pending";
  order.updatedAt = new Date().toISOString();
  return order;
}
