import { at } from "@/amerta/i18n/admin";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";
import { OrderDetails } from "./Details";
import { OrderItems } from "./Items";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";

export const OrderAdmin: React.FC<any> = async ({ i18n }) => {
  const salesChannel = await getSalesChannel();
  if (!salesChannel) return <div style={{ backgroundColor: "#00000005", padding: "1.5rem", borderRadius: "0px" }}>{at("orderView_noSalesChannel", null, i18n ? { i18n } : null)}</div>;
  const currency = getDefaultCurrency(salesChannel);
  return (
    <div style={{ backgroundColor: "#00000005", padding: "1.5rem", borderRadius: "0px" }}>
      <OrderDetails />
      <OrderItems currency={currency} />
    </div>
  );
};
