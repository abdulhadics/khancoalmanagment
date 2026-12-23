import { RowLink } from "./row-actions";

export function PartyActions({
  kind,
  id,
  active,
}: {
  kind: "customer" | "supplier";
  id: string;
  active: boolean;
}) {
  const customer = kind === "customer";
  return (
    <>
      <RowLink
        kind="view"
        href={`/details/${customer ? "customers" : "suppliers"}?partyId=${id}`}
      />
      {active && (
        <>
          <RowLink
            kind={customer ? "receive" : "pay"}
            href={
              customer
                ? `/account?receive=${id}#customer-receipt`
                : `/account?pay=${id}#supplier-payment`
            }
          />
          <RowLink kind="order" href={`/orders?${kind}Id=${id}`} />
        </>
      )}
    </>
  );
}
