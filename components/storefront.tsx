"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowLeft, Check, ChevronRight, Clock3, MapPin, Minus, Pizza, PlayCircle, Plus, Search, ShieldCheck, ShoppingBag, Store, X } from "lucide-react";
import { PizzaConfigurator, PizzaModePicker, type PizzaMode } from "@/components/pizza-configurator";
import { pizzaHalfPrice } from "@/lib/pizza-pricing";
import { StoreCustomerAccount } from "@/components/store-customer-account";
import { confirmAgeGate, readAndSyncAgeGate } from "@/lib/age-gate";
import {
  loadStoreCustomerProfile,
  rememberCustomerOrder,
  saveStoreCustomerProfile,
  type StoredOrderItem,
} from "@/lib/store-customer-memory";
import { createOrderClaimToken } from "@/lib/store-customer-order-claim";
import type {
  PublicCheckoutInput,
  PublicCheckoutResult,
  PublicFulfillmentType,
  PublicPaymentMethod,
  PublicStorePayload,
  PublicStoreProduct,
} from "@/lib/public-storefront-types";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const safeHexColor = (value?: string) => (value && /^#[0-9a-f]{3,8}$/i.test(value.trim()) ? value.trim() : undefined);

type CartItem = StoredOrderItem;
type Address = { street:string; number:string; complement:string; district:string; city:string; postalCode:string };
const emptyAddress: Address = { street:"", number:"", complement:"", district:"", city:"", postalCode:"" };
const productPrice = (product: PublicStoreProduct) => product.promotionalPrice ?? product.price;
const cartHasAgeRestrictedProduct = (store:PublicStorePayload,cart:CartItem[]) => cart.some((item)=>{
  const first=store.products.find((product)=>product.id===item.productId);
  const second=item.configuration?.kind==="pizza"&&item.configuration.mode==="half"&&item.configuration.secondProductId
    ? store.products.find((product)=>product.id===item.configuration?.secondProductId)
    : undefined;
  return Boolean(first?.requiresAgeVerification||second?.requiresAgeVerification);
});

function BrandLogoBadge({
  logoUrl,
  logoText,
  name,
  hero = false,
}: {
  logoUrl?: string;
  logoText: string;
  name: string;
  hero?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(logoUrl && !imgFailed);
  return (
    <span className={hero ? "store-logo hero" : "store-logo"} style={showImage ? { padding: hero ? 6 : 3, background: "#ffffff", overflow: "hidden" } : undefined}>
      {showImage ? (
        <img
          src={logoUrl}
          alt={name}
          onError={() => setImgFailed(true)}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        />
      ) : (
        logoText
      )}
    </span>
  );
}

export function Storefront({ slug, skipAgeGate = false }: { slug: string; skipAgeGate?: boolean }) {
  const [store,setStore] = useState<PublicStorePayload|null>(null);
  const [loading,setLoading] = useState(true);
  const [fatalError,setFatalError] = useState("");
  const [ageReady,setAgeReady] = useState(skipAgeGate);
  const [ageConfirmed,setAgeConfirmed] = useState(skipAgeGate);
  const [search,setSearch] = useState("");
  const [category,setCategory] = useState("all");
  const [cart,setCart] = useState<CartItem[]>([]);
  const [cartOpen,setCartOpen] = useState(false);
  const [pizzaOpen,setPizzaOpen] = useState(false);
  const [pizzaMode,setPizzaMode] = useState<PizzaMode | undefined>(undefined);
  const openPizza = (mode?: PizzaMode) => { setPizzaMode(mode); setPizzaOpen(true); };
  const [checkout,setCheckout] = useState(false);
  const [confirmed,setConfirmed] = useState<PublicCheckoutResult|null>(null);
  const [message,setMessage] = useState<{type:"success"|"error";text:string}|null>(null);
  const [preferredCoupon,setPreferredCoupon] = useState("");

  useEffect(()=>{
    if(skipAgeGate){setAgeConfirmed(true);setAgeReady(true);return;}
    const accepted = readAndSyncAgeGate(slug);
    setAgeConfirmed(accepted);
    setAgeReady(true);
  },[slug,skipAgeGate]);

  useEffect(()=>{
    const controller = new AbortController();
    async function load(){
      setLoading(true);setFatalError("");
      try{
        const response = await fetch(`/api/storefront/${encodeURIComponent(slug)}`,{signal:controller.signal,cache:"no-store"});
        const body = await response.json() as PublicStorePayload|{error?:string};
        if(!response.ok) throw new Error("error" in body && body.error ? body.error : "Loja indisponível.");
        setStore(body as PublicStorePayload);
      }catch(error){if((error as Error).name!=="AbortError")setFatalError(error instanceof Error?error.message:"Loja indisponível.");}
      finally{setLoading(false);}
    }
    void load();return()=>controller.abort();
  },[slug]);

  useEffect(()=>{
    const listener = (event:Event)=>{
      const detail = (event as CustomEvent<StoredOrderItem[]>).detail;
      if(!Array.isArray(detail)||!store)return;
      const next:CartItem[]=[];
      for(const item of detail){
        const product = store.products.find((candidate)=>candidate.id===item.productId);
        if(!product||product.status!=="available")continue;
        const second = item.configuration?.kind === "pizza" && item.configuration.mode === "half" && item.configuration.secondProductId
          ? store.products.find((candidate)=>candidate.id===item.configuration?.secondProductId)
          : undefined;
        if(item.configuration?.kind === "pizza" && item.configuration.mode === "half" && (!second || second.status!=="available")) continue;
        if (second && store.config.pizzaHalfPriceRule === "average" && (product.trackStock || second.trackStock || product.id === second.id || product.categoryId !== second.categoryId || product.pizzaSize !== second.pizzaSize)) continue;
        const quantity = product.trackStock ? Math.min(item.quantity,product.currentStock) : item.quantity;
        if(quantity<1)continue;
        const unitPrice = second ? pizzaHalfPrice(productPrice(product),productPrice(second),store.config.pizzaHalfPriceRule) : productPrice(product);
        next.push({...item,productName:item.configuration ? item.productName : product.name,unitPrice,quantity});
      }
      if(!next.length){setMessage({type:"error",text:"Os itens desse pedido não estão disponíveis no momento."});return;}
      setCart(next);setCartOpen(true);setMessage({type:"success",text:"Pedido anterior adicionado ao carrinho."});
    };
    window.addEventListener("attual-one:reorder",listener);return()=>window.removeEventListener("attual-one:reorder",listener);
  },[store]);

  useEffect(()=>{
    const listener=(event:Event)=>{
      const code=String((event as CustomEvent<string>).detail??"").trim().toUpperCase();
      if(!code)return;
      setPreferredCoupon(code);
      setMessage({type:"success",text:`Cupom ${code} selecionado. Adicione seus itens e finalize o pedido para usá-lo.`});
      if(cart.length) setCartOpen(true);
    };
    window.addEventListener("attual-one:use-coupon",listener);
    return()=>window.removeEventListener("attual-one:use-coupon",listener);
  },[cart.length]);

  const pizzaProducts = useMemo(()=>store?.products.filter((product)=>product.isPizza)??[],[store]);
  const pizzaCategoryIds = useMemo(()=>new Set(pizzaProducts.map((product)=>product.categoryId)),[pizzaProducts]);
  const pizzaEnabled = Boolean(store?.config.pizzaConfiguratorEnabled && pizzaProducts.length);
  const query = search.trim().toLocaleLowerCase("pt-BR");
  const pizzaMatchesSearch = !query || pizzaProducts.some((product)=>`${product.pizzaFlavor??product.name} ${product.description}`.toLocaleLowerCase("pt-BR").includes(query));
  const quickPizza = pizzaEnabled && slug === "padaria-conquista" && store?.config.pizzaHalfPriceRule === "average";
  const showPizzaCard = pizzaEnabled && (category==="all" || pizzaCategoryIds.has(category)) && pizzaMatchesSearch;
  const products = useMemo(()=>store?.products.filter((product)=>{
    if(pizzaEnabled && product.isPizza)return false;
    return (category==="all"||product.categoryId===category)&&`${product.name} ${product.description}`.toLocaleLowerCase("pt-BR").includes(query);
  })??[],[store,category,query,pizzaEnabled]);
  const subtotal = cart.reduce((sum,item)=>sum+item.unitPrice*item.quantity,0);
  const itemCount = cart.reduce((sum,item)=>sum+item.quantity,0);
  const containsAgeRestricted = Boolean(store&&cartHasAgeRestrictedProduct(store,cart));

  function addItem(product:PublicStoreProduct){
    if(!store||((!store.config.open&&!store.config.acceptOrdersWhenClosed)||product.status!=="available"))return;
    setCart((current)=>{
      const existing=current.find((item)=>item.productId===product.id&&!item.configuration&&!item.additions.length&&!item.note);
      if(existing){const q=existing.quantity+1;if(product.trackStock&&q>product.currentStock){setMessage({type:"error",text:"Quantidade acima do estoque disponível."});return current;}return current.map((item)=>item===existing?{...item,quantity:q}:item);}
      return [...current,{productId:product.id,productName:product.name,unitPrice:productPrice(product),quantity:1,additions:[],note:""}];
    });
    setMessage({type:"success",text:`${product.name} adicionado ao carrinho.`});
  }

  function addConfiguredPizza(item:StoredOrderItem){
    setCart((current)=>[...current,item]);
    setPizzaOpen(false);
    setMessage({type:"success",text:`${item.productName} adicionada ao carrinho.`});
  }

  function updateQuantity(index:number,quantity:number){setCart((current)=>{if(quantity<=0)return current.filter((_,i)=>i!==index);const item=current[index],product=store?.products.find((candidate)=>candidate.id===item.productId);if(product?.trackStock&&quantity>product.currentStock){setMessage({type:"error",text:"Quantidade acima do estoque disponível."});return current;}return current.map((candidate,i)=>i===index?{...candidate,quantity}:candidate);});}
  function updateItem(index:number,patch:Partial<Pick<CartItem,"additions"|"note">>){setCart((current)=>current.map((item,i)=>i===index?{...item,...patch}:item));}

  if(loading)return <div className="store-loading"><span className="store-logo">AO</span><p>Preparando a loja...</p></div>;
  if(!store||fatalError)return <div className="store-loading"><span className="store-logo">AO</span><p>{fatalError||"Loja não encontrada."}</p></div>;

  const primaryColor = safeHexColor(store.config.primaryColor);
  const secondaryColor = safeHexColor(store.config.secondaryColor);
  const brandThemeStyle = (primaryColor || secondaryColor)
    ? ({
        ...(primaryColor ? { "--petroleum": primaryColor, "--petroleum-deep": primaryColor, "--blue": primaryColor } : {}),
        ...(secondaryColor ? { "--coral": secondaryColor, "--orange": secondaryColor } : {}),
      } as CSSProperties)
    : undefined;
  const coverStyle = primaryColor
    ? { background: `linear-gradient(120deg, ${primaryColor}, ${secondaryColor ?? primaryColor})` }
    : undefined;

  if (!skipAgeGate && ageReady && (store.config.alcoholMinAge ?? 0) >= 18 && !ageConfirmed) {
    return (
      <main
        className="grid min-h-screen place-items-center p-6"
        style={{ background: `linear-gradient(145deg, ${primaryColor ?? "#0f172a"}, ${secondaryColor ?? "#334155"})` }}
      >
        <section className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl">
          <div className="mx-auto flex justify-center">
            <BrandLogoBadge logoUrl={store.config.logoUrl} logoText={store.config.logoText} name={store.config.name} hero />
          </div>
          <p className="mt-5 text-[11px] font-black uppercase tracking-[0.18em] text-slate-500">{store.config.name}</p>
          <h1 className="mt-2 text-2xl font-black text-slate-950">Confirmação de idade (18+)</h1>
          <div className="mt-4 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-amber-950">
            <ShieldCheck size={22} className="mt-0.5 shrink-0" />
            <span className="text-xs leading-5">
              <strong className="block text-sm">Conteúdo com bebidas alcoólicas</strong>
              Para acessar a loja completa, confirme que você tem 18 anos ou mais. A entrega de bebida alcoólica é permitida somente a maiores de idade.
            </span>
          </div>
          <button
            type="button"
            className="mt-5 w-full rounded-xl px-4 py-3.5 text-sm font-black text-white shadow-sm"
            style={{ background: primaryColor ?? "#0f172a" }}
            onClick={() => {
              confirmAgeGate(slug);
              setAgeConfirmed(true);
            }}
          >
            Tenho 18 anos ou mais
          </button>
          <a href="/loja" className="mt-3 block text-xs font-semibold text-slate-500 hover:underline">
            Voltar ao diretório de lojas
          </a>
        </section>
      </main>
    );
  }

  const location=[store.config.city,store.config.state].filter(Boolean).join("/");
  const orderDisabled=!store.config.open&&!store.config.acceptOrdersWhenClosed;

  return <div className="public-store" style={brandThemeStyle}>
    {message&&<div className={`store-message ${message.type}`}>{message.text}<button onClick={()=>setMessage(null)} aria-label="Fechar mensagem"><X size={15}/></button></div>}
    <header className="store-top"><a href="#cardapio" className="store-brand"><BrandLogoBadge logoUrl={store.config.logoUrl} logoText={store.config.logoText} name={store.config.name} /><span><strong>{store.config.name}</strong><small>{store.config.tagline}</small></span></a><button className="store-cart-button" onClick={()=>setCartOpen(true)} aria-label="Abrir carrinho"><ShoppingBag/><span>{itemCount}</span><strong>{money.format(subtotal)}</strong></button></header>
    <section className="store-cover" style={coverStyle}><div className="cover-pattern"/><div className="store-cover-copy"><BrandLogoBadge logoUrl={store.config.logoUrl} logoText={store.config.logoText} name={store.config.name} hero /><div><p className="eyebrow">LOJA ONLINE</p><h1>{store.config.coverMessage}</h1><div className="store-meta"><span className={store.config.open?"open":"closed"}><i/>{store.config.open?"Aberto agora":"Fechado"}</span><span><Clock3/>{store.config.openingHours}</span>{location&&<span><MapPin/>{location}</span>}</div></div></div></section>
    {store.config.promotionNote&&<div className="mx-auto mt-4 max-w-6xl px-4"><div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-bold text-amber-950">{store.config.promotionNote}</div></div>}
    {!store.config.open&&<div className="closed-banner"><Store/><span><strong>Loja fechada</strong><small>{store.config.closedMessage}</small></span></div>}
    <main id="cardapio" className="store-content">
      {quickPizza && <PizzaModePicker disabled={orderDisabled} onChoose={openPizza}/>}
      <section className="store-toolbar"><label><Search/><input value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Buscar produtos"/></label><nav aria-label="Categorias"><button className={category==="all"?"active":""} onClick={()=>setCategory("all")}>Todos</button>{store.categories.map((item)=><button key={item.id} className={category===item.id?"active":""} onClick={()=>setCategory(item.id)}>{item.name}</button>)}</nav></section>
      {!showPizzaCard&&products.length===0?<div className="store-empty"><Search/><h2>Nenhum produto encontrado</h2><p>Tente outra busca ou categoria.</p></div>:<section className="store-products">
        {showPizzaCard&&!quickPizza&&<button type="button" disabled={orderDisabled} onClick={()=>openPizza()} className="group overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60">
          <div className="flex min-h-[210px] flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-4"><span className="grid h-14 w-14 place-items-center rounded-full bg-amber-500 text-white shadow"><Pizza size={30}/></span><span className="rounded-full bg-slate-950 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white">Inteira ou meio a meio</span></div>
            <div className="mt-8"><small className="font-black uppercase tracking-[.18em] text-amber-700">PIZZAS</small><h2 className="mt-1 text-2xl font-black text-slate-950">Monte sua pizza</h2><p className="mt-2 text-sm leading-5 text-slate-600">Escolha inteira ou meio a meio, tamanho e sabores em poucos passos.</p><span className="mt-5 flex items-center gap-1 text-sm font-black text-amber-700">Começar pedido <ChevronRight size={17}/></span></div>
          </div>
        </button>}
        {products.map((product)=><ProductCard key={product.id} product={product} companyName={store.config.name} disabled={orderDisabled} onAdd={()=>addItem(product)}/>)}</section>}
    </main>
    <footer className="store-footer"><BrandLogoBadge logoUrl={store.config.logoUrl} logoText={store.config.logoText} name={store.config.name} /><p>{store.config.name} · Loja criada com ATTUAL ONE</p></footer>
    <StoreCustomerAccount slug={slug}/>
    {cart.length>0&&<button className="mobile-cart-bar" onClick={()=>setCartOpen(true)}><span>{itemCount} itens</span><strong>Ver carrinho · {money.format(subtotal)}</strong></button>}
    {pizzaOpen&&<PizzaConfigurator products={pizzaProducts} initialMode={pizzaMode} priceRule={store.config.pizzaHalfPriceRule} disabled={orderDisabled} onClose={()=>setPizzaOpen(false)} onAdd={addConfiguredPizza}/>}
    {cartOpen&&<CartDrawer cart={cart} subtotal={subtotal} containsAgeRestricted={containsAgeRestricted} onClose={()=>setCartOpen(false)} onQuantity={updateQuantity} onItem={updateItem} onClear={()=>setCart([])} onCheckout={()=>{setCartOpen(false);setCheckout(true);}}/>}
    {checkout&&<CheckoutModal slug={slug} store={store} cart={cart} subtotal={subtotal} initialCoupon={preferredCoupon} onClose={()=>setCheckout(false)} onConfirmed={(order)=>{setCheckout(false);setCart([]);setPreferredCoupon("");setConfirmed(order);window.dispatchEvent(new Event("attual-one:customer-memory-updated"));}}/>}
    {confirmed&&<Confirmation order={confirmed} slug={slug} onClose={()=>setConfirmed(null)}/>}
  </div>;
}

function ProductCard({product,companyName,disabled,onAdd}:{product:PublicStoreProduct;companyName:string;disabled:boolean;onAdd:()=>void}){
  const unavailable=product.status!=="available"||disabled;
  return <article className={`store-product-card ${unavailable?"unavailable":""}`}>
    <div className="store-product-photo">
      {product.imageUrl?<span style={{backgroundImage:`url(${product.imageUrl})`}}/>:<span className="food-placeholder">{product.name.split(" ").map((part)=>part[0]).slice(0,2).join("")}</span>}
      {product.promotionalPrice!==undefined&&<em>OFERTA</em>}
      {product.status==="out_of_stock"&&<b>ESGOTADO</b>}
      {product.requiresAgeVerification&&<span className="absolute bottom-2 left-2 rounded-full bg-slate-950 px-2.5 py-1 text-[10px] font-black text-white">18+</span>}
    </div>
    <div className="store-product-info">
      <small>{companyName}</small>
      <h2>{product.name}</h2>
      <p>{product.description}</p>
      {product.videoUrl&&<details className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-black text-slate-800"><PlayCircle size={16}/>Ver vídeo do produto</summary>
        <video src={product.videoUrl} poster={product.imageUrl||undefined} controls preload="metadata" playsInline className="mt-2 w-full rounded-lg bg-black"/>
      </details>}
      {product.requiresAgeVerification&&<div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-amber-800"><ShieldCheck size={14}/>Bebida alcoólica · entrega somente a maior de 18 anos</div>}
      <div><span>{product.promotionalPrice!==undefined&&<del>{money.format(product.price)}</del>}<strong>{money.format(product.promotionalPrice??product.price)}</strong></span><button onClick={onAdd} disabled={unavailable} aria-label={`Adicionar ${product.name}`}><Plus/></button></div>
    </div>
  </article>;
}

function CartDrawer({cart,subtotal,containsAgeRestricted,onClose,onQuantity,onItem,onClear,onCheckout}:{cart:CartItem[];subtotal:number;containsAgeRestricted:boolean;onClose:()=>void;onQuantity:(index:number,quantity:number)=>void;onItem:(index:number,patch:Partial<Pick<CartItem,"additions"|"note">>)=>void;onClear:()=>void;onCheckout:()=>void}){return <div className="store-overlay"><aside className="cart-drawer" role="dialog" aria-modal="true"><header><div><p className="eyebrow">SEU PEDIDO</p><h2>Carrinho</h2></div><button onClick={onClose} aria-label="Fechar carrinho"><X/></button></header><div className="cart-items">{cart.map((item,index)=><article key={`${item.productId}-${index}`}><div><strong>{item.productName}</strong>{!item.configuration&&<input value={item.additions.join(", ")} placeholder="Adicionais (separe por vírgula)" onChange={(event)=>onItem(index,{additions:event.target.value.split(",").map((value)=>value.trim()).filter(Boolean).slice(0,20)})}/>}<input value={item.note} maxLength={500} placeholder="Alguma observação?" onChange={(event)=>onItem(index,{note:event.target.value})}/></div><div className="cart-item-bottom"><span className="qty"><button onClick={()=>onQuantity(index,item.quantity-1)}><Minus/></button><b>{item.quantity}</b><button onClick={()=>onQuantity(index,item.quantity+1)}><Plus/></button></span><strong>{money.format(item.unitPrice*item.quantity)}</strong></div></article>)}</div>{containsAgeRestricted&&<div className="mx-4 mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950"><strong className="flex items-center gap-2"><ShieldCheck size={16}/>Pedido contém bebida alcoólica — 18+</strong><span className="mt-1 block">A bebida só poderá ser entregue ou retirada por uma pessoa maior de 18 anos mediante conferência de documento com foto.</span></div>}<div className="cart-summary"><span>Subtotal <strong>{money.format(subtotal)}</strong></span><span className="total">Total parcial <strong>{money.format(subtotal)}</strong></span><button className="store-primary" disabled={!cart.length} onClick={onCheckout}>Continuar para o checkout <ChevronRight/></button><button className="clear-cart" onClick={onClear}>Limpar carrinho</button></div></aside></div>}

function CheckoutModal({slug,store,cart,subtotal,initialCoupon,onClose,onConfirmed}:{slug:string;store:PublicStorePayload;cart:CartItem[];subtotal:number;initialCoupon:string;onClose:()=>void;onConfirmed:(order:PublicCheckoutResult)=>void}){
  const [identified,setIdentified]=useState(true),[name,setName]=useState(""),[phone,setPhone]=useState("");
  const [fulfillment,setFulfillment]=useState<PublicFulfillmentType>("pickup");
  const [address,setAddress]=useState<Address>({...emptyAddress,city:store.config.city});
  const [payment,setPayment]=useState<PublicPaymentMethod>("pix"),[coupon,setCoupon]=useState(initialCoupon),[error,setError]=useState(""),[sending,setSending]=useState(false);
  const [ageAcknowledged,setAgeAcknowledged]=useState(false);
  const [submissionId]=useState(()=>crypto.randomUUID());
  const [claimToken]=useState(()=>createOrderClaimToken());
  const zones=store.deliveryZones??[];
  const selectedZone=zones.find((zone)=>zone.name.toLocaleLowerCase("pt-BR")===address.district.trim().toLocaleLowerCase("pt-BR"));
  const defaultZone=zones.find((zone)=>zone.isDefault);
  const fee=fulfillment==="delivery"?(selectedZone?.fee??defaultZone?.fee??store.config.deliveryFee):0;
  const containsAgeRestricted=cartHasAgeRestrictedProduct(store,cart);

  useEffect(()=>{const profile=loadStoreCustomerProfile(slug);if(!profile)return;setName(profile.name);setPhone(profile.phone);setAddress({...emptyAddress,...profile.address,city:profile.address.city||store.config.city});},[slug,store.config.city]);
  useEffect(()=>{if(initialCoupon)setCoupon(initialCoupon);},[initialCoupon]);

  async function submit(){
    if(sending)return;setSending(true);setError("");
    if(fulfillment==="delivery"&&!address.district.trim()){setError("Selecione o bairro da entrega.");setSending(false);return;}
    if(containsAgeRestricted&&!ageAcknowledged){setError("Confirme que a bebida alcoólica será recebida por uma pessoa maior de 18 anos com documento com foto.");setSending(false);return;}
    const input:PublicCheckoutInput={submissionId,claimToken,identified,name,phone,fulfillment,address:fulfillment==="delivery"?address:undefined,paymentMethod:payment,couponCode:coupon.trim()||undefined,ageConfirmed:containsAgeRestricted?ageAcknowledged:undefined,items:cart.map((item)=>({productId:item.productId,quantity:item.quantity,additions:item.additions,note:item.note,configuration:item.configuration}))};
    try{
      const response=await fetch(`/api/storefront/${encodeURIComponent(slug)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
      const body=await response.json() as {order?:PublicCheckoutResult;error?:string};
      if(!response.ok||!body.order)throw new Error(body.error||"Não foi possível concluir o pedido.");
      if(identified){saveStoreCustomerProfile(slug,{name:name.trim(),phone:phone.trim(),address:{...address}});}
      rememberCustomerOrder(slug,{id:body.order.id,number:body.order.number,total:body.order.total,status:body.order.status,paymentStatus:body.order.paymentStatus,fulfillment:body.order.fulfillment,createdAt:body.order.createdAt,trackingToken:body.order.trackingToken,claimToken:body.order.claimToken,items:cart.map((item)=>({...item,additions:[...item.additions]}))});
      onConfirmed(body.order);
    }catch(requestError){setError(requestError instanceof Error?requestError.message:"Não foi possível concluir o pedido.");setSending(false);}
  }

  return <div className="store-overlay checkout-overlay"><section className="checkout-modal"><header><button onClick={onClose}><ArrowLeft/></button><div><p className="eyebrow">ÚLTIMA ETAPA</p><h2>Finalizar pedido</h2></div></header><div className="checkout-body"><section><h3>Identificação</h3><label className="anonymous-check"><input type="checkbox" checked={!identified} onChange={(event)=>setIdentified(!event.target.checked)}/>Comprar sem identificação</label>{identified&&<div className="checkout-grid"><label>Nome<input value={name} onChange={(event)=>setName(event.target.value)}/></label><label>Telefone<input value={phone} onChange={(event)=>setPhone(event.target.value)}/></label></div>}</section><section><h3>Como você quer receber?</h3><div className="checkout-options">{[["pickup","Retirada"],["delivery","Entrega"],["dine_in","Consumo local"]].map(([value,label])=><button key={value} className={fulfillment===value?"active":""} onClick={()=>setFulfillment(value as PublicFulfillmentType)}>{label}</button>)}</div>{fulfillment==="delivery"&&<div className="checkout-grid address"><label>Rua<input value={address.street} onChange={(event)=>setAddress({...address,street:event.target.value})}/></label><label>Número<input value={address.number} onChange={(event)=>setAddress({...address,number:event.target.value})}/></label><label>Bairro{zones.length>0?<select value={address.district} onChange={(event)=>setAddress({...address,district:event.target.value})} className="rounded-lg border border-[#e2d9cf] bg-white p-2.5"><option value="">Selecione o bairro</option>{zones.map((zone)=><option key={zone.id} value={zone.name}>{zone.name} · {money.format(zone.fee)}</option>)}</select>:<input value={address.district} onChange={(event)=>setAddress({...address,district:event.target.value})}/>}</label><label>Complemento<input value={address.complement} onChange={(event)=>setAddress({...address,complement:event.target.value})}/></label>{zones.length>0&&address.district&&<div className="col-span-full rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"><strong>Taxa para {address.district}: {money.format(fee)}</strong>{selectedZone?.distanceBand&&<span> · referência {selectedZone.distanceBand}</span>}</div>}</div>}</section><section><h3>Pagamento</h3><div className="checkout-options">{[["pix","Pix"],["cash","Dinheiro"],["credit_card","Crédito"],["debit_card","Débito"]].map(([value,label])=><button key={value} className={payment===value?"active":""} onClick={()=>setPayment(value as PublicPaymentMethod)}>{label}</button>)}</div></section><section><h3>Cupom</h3><div className="coupon-input"><input value={coupon} onChange={(event)=>setCoupon(event.target.value.toUpperCase())} placeholder="Digite o código"/></div>{initialCoupon&&coupon===initialCoupon&&<div className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Cupom da sua conta selecionado.</div>}<small>O desconto é validado no servidor ao confirmar o pedido.</small></section>{containsAgeRestricted&&<section className="rounded-xl border border-amber-300 bg-amber-50 p-4"><div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-amber-700" size={20}/><div><h3 className="m-0 text-amber-950">Bebida alcoólica — somente 18+</h3><p className="mt-1 text-sm leading-5 text-amber-900">O pedido pode incluir outros produtos normalmente. A bebida alcoólica, porém, só será entregue ou retirada por uma pessoa maior de 18 anos após conferência de documento com foto.</p><label className="mt-3 flex cursor-pointer items-start gap-2 text-sm font-semibold text-amber-950"><input className="mt-1" type="checkbox" checked={ageAcknowledged} onChange={(event)=>setAgeAcknowledged(event.target.checked)}/><span>Entendi e confirmo que haverá um responsável maior de 18 anos com documento no momento da entrega ou retirada.</span></label></div></div></section>}{error&&<div className="checkout-error">{error}</div>}</div><footer><div><span>Subtotal <b>{money.format(subtotal)}</b></span><span>Entrega <b>{money.format(fee)}</b></span><span className="total">Total antes do cupom <b>{money.format(subtotal+fee)}</b></span></div><button className="store-primary" disabled={sending||!cart.length||(containsAgeRestricted&&!ageAcknowledged)} onClick={()=>void submit()}>{sending?"Enviando...":"Confirmar pedido"}</button></footer></section></div>;
}

function Confirmation({order,slug,onClose}:{order:PublicCheckoutResult;slug:string;onClose:()=>void}){const trackingHref=order.trackingToken?`/loja/${encodeURIComponent(slug)}/rastreamento/${encodeURIComponent(order.trackingToken)}`:null;return <div className="store-overlay confirmation-overlay"><section className="confirmation"><span className="confirmation-check"><Check/></span><p className="eyebrow">PEDIDO CONFIRMADO</p><h1>Obrigado pelo pedido!</h1><p>Seu pedido <strong>#{order.number}</strong> foi recebido.</p>{order.requiresAgeDocument&&<div className="my-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left text-sm leading-5 text-amber-950"><strong className="flex items-center gap-2"><ShieldCheck size={17}/>Bebida alcoólica — documento obrigatório</strong><span className="mt-1 block">Na entrega ou retirada será solicitado documento com foto de uma pessoa maior de 18 anos. Sem a conferência, a bebida alcoólica não poderá ser entregue.</span></div>}<div className="confirmation-total">{order.discount>0&&<span>Desconto: -{money.format(order.discount)}</span>}<strong>{money.format(order.total)}</strong></div><div className="timeline"><div className="done"><i><Check/></i><span>Pedido recebido</span></div><div><i>2</i><span>Aguardando confirmação</span></div><div><i>3</i><span>Preparação</span></div><div><i>4</i><span>Concluído</span></div></div>{order.fulfillment==="delivery"&&trackingHref&&<a className="store-primary" href={trackingHref} style={{marginBottom:8}}>Acompanhar minha entrega <ChevronRight/></a>}<button className="store-primary" onClick={onClose}>Voltar à loja</button></section></div>}
