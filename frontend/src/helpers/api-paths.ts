export const apiPaths = {
  plans: '/api/plans',
  clock: '/api/clock',
  invoices: '/api/invoices',
  currentSubscription: '/api/subscriptions/current',
  subscribe: '/api/subscriptions',
  paymentMethod: '/api/payment-method',
  simulate: '/api/billing/simulate',
  preview: (subscriptionId: string, planId: string) =>
    `/api/subscriptions/${subscriptionId}/preview?planId=${planId}`,
  changePlan: (subscriptionId: string) => `/api/subscriptions/${subscriptionId}/change-plan`,
  cancel: (subscriptionId: string) => `/api/subscriptions/${subscriptionId}/cancel`,
} as const;
