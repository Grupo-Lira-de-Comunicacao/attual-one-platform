"use client";
import { useState } from "react";
import { Storefront } from "@/components/storefront";
import { OrderModal } from "@/components/commerce-manager";
import type { OrderDraft, OrderItem } from "@/lib/commerce-types";

const draft: OrderDraft={customerName:"Cliente fictício",items:[],fulfillment:"pickup",discount:0,deliveryFee:0,paymentMethod:"pix",paymentStatus:"pending"};

// Copied into a disposable Next dev server by the CI runner only. Never delivered as a production route.
export default function PizzaFixture() {
  const [admin,setAdmin]=useState(false);
  const [value,setValue]=useState<OrderDraft>(draft);
  const [saved,setSaved]=useState<OrderItem[]>([]);
  return <>
    <button type="button" onClick={()=>setAdmin(true)}>Abrir pedido administrativo de teste</button>
    <Storefront slug="padaria-conquista" />
    {admin&&<OrderModal value={value} editing={false} customers={[]} products={[]} padariaCompanyId="fixture-company" onChange={setValue} onClose={()=>setAdmin(false)} onSave={()=>{setSaved(value.items);setAdmin(false);}}/>}
    <pre data-testid="saved-items">{JSON.stringify(saved)}</pre>
  </>;
}
