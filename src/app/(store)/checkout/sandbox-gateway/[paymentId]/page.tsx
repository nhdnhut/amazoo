import { redirect } from 'next/navigation';

export default async function LegacySandboxGatewayRedirect({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  const { paymentId } = await params;
  redirect(`/checkout/card-gateway/${paymentId}`);
}
