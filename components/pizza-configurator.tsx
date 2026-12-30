"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Pizza, Search, X } from "lucide-react";
import type { PublicStoreProduct } from "@/lib/public-storefront-types";
import { pizzaHalfPrice, type PizzaHalfPriceRule } from "@/lib/pizza-pricing";
import type { StoredOrderItem } from "@/lib/store-customer-memory";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export type PizzaMode = "whole" | "half";

type Props = {
  products: PublicStoreProduct[];
  initialMode?: PizzaMode;
  priceRule?: PizzaHalfPriceRule;
  admin?: boolean;
  disabled: boolean;
  onClose: () => void;
  onAdd: (item: StoredOrderItem) => void;
};

function priceOf(product: PublicStoreProduct) {
  return product.promotionalPrice ?? product.price;
}

function sizeRank(size: string) {
  const normalized = size.toLocaleLowerCase("pt-BR");
  if (normalized.includes("grande")) return 1;
  if (normalized.includes("média") || normalized.includes("media")) return 2;
  if (normalized.includes("pequena")) return 3;
  if (normalized.includes("broto")) return 4;
  return 10;
}

export function PizzaModePicker({ disabled, onChoose }: { disabled?: boolean; onChoose: (mode: PizzaMode) => void }) {
  return <section className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 sm:p-5">
    <h2 className="mb-3 text-base font-bold text-slate-950">Como você quer sua pizza?</h2>
    <div className="grid grid-cols-2 gap-2 sm:gap-3">
      <button type="button" disabled={disabled} onClick={()=>onChoose("whole")} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-white p-3 text-center text-slate-950 hover:bg-amber-100 disabled:opacity-50">
        <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-amber-600 bg-amber-100 text-amber-800"><Pizza size={22}/></span><strong>Pizza inteira</strong><small className="text-slate-600">1 sabor</small>
      </button>
      <button type="button" disabled={disabled} onClick={()=>onChoose("half")} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-white p-3 text-center text-slate-950 hover:bg-amber-100 disabled:opacity-50">
        <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full border-2 border-amber-600 bg-amber-100 text-amber-800 font-black">½</span><strong>Meio a meio</strong><small className="text-slate-600">2 sabores</small>
      </button>
    </div>
  </section>;
}

export function PizzaConfigurator({ products, disabled, initialMode, priceRule = "highest", admin = false, onClose, onAdd }: Props) {
  const [step, setStep] = useState(initialMode ? 2 : 1);
  const [mode, setMode] = useState<PizzaMode | null>(initialMode ?? null);
  const [size, setSize] = useState("");
  const [firstId, setFirstId] = useState("");
  const [secondId, setSecondId] = useState("");
  const [firstConfirmed, setFirstConfirmed] = useState(false);
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");

  const explicitConfirm = Boolean(initialMode || admin);
  const eligibleProducts = useMemo(() => products.filter(p => !explicitConfirm || (p.status === "available" && (mode !== "half" || priceRule !== "average" || !p.trackStock))), [products, mode, priceRule, explicitConfirm]);
  const sizes = useMemo(() => Array.from(new Set(eligibleProducts.map((product) => product.pizzaSize).filter((value): value is string => Boolean(value)))).sort((a,b) => sizeRank(a)-sizeRank(b) || a.localeCompare(b,"pt-BR")), [eligibleProducts]);
  const sizeProducts = useMemo(() => eligibleProducts.filter((product) => product.pizzaSize === size && product.status === "available"), [eligibleProducts, size]);
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pt-BR");
    return sizeProducts
      .filter((product) => !query || `${product.pizzaFlavor ?? product.name} ${product.description}`.toLocaleLowerCase("pt-BR").includes(query))
      .sort((a,b) => (a.pizzaFlavor ?? a.name).localeCompare(b.pizzaFlavor ?? b.name,"pt-BR"));
  }, [sizeProducts, search]);

  const first = products.find((product) => product.id === firstId);
  const second = products.find((product) => product.id === secondId);
  const finalPrice = first ? (mode === "half" && second ? pizzaHalfPrice(priceOf(first), priceOf(second), priceRule) : priceOf(first)) : 0;

  function chooseMode(next: PizzaMode) {
    setMode(next);
    setFirstId("");
    setFirstConfirmed(false);
    setSecondId("");
    setStep(2);
  }

  function chooseSize(next: string) {
    setSize(next);
    setFirstId("");
    setFirstConfirmed(false);
    setSecondId("");
    setSearch("");
    setStep(3);
  }

  function chooseFlavor(product: PublicStoreProduct) {
    if (explicitConfirm) {
      if (mode === "half" && firstConfirmed) {
        if (product.id !== firstId && product.categoryId === first?.categoryId) setSecondId(product.id);
      } else { setFirstId(product.id); setSecondId(""); }
      return;
    }
    if (mode === "whole") {
      setFirstId(product.id);
      setStep(4);
      return;
    }
    if (!firstId) {
      setFirstId(product.id);
      setSearch("");
      return;
    }
    if (product.id === firstId) return;
    setSecondId(product.id);
    setStep(4);
  }

  function back() {
    if (step <= 1 || (initialMode && step === 2)) { onClose(); return; }
    if (step === 4) {
      if (mode === "half") setSecondId("");
      setStep(3);
      return;
    }
    if (step === 3) {
      if (explicitConfirm && mode === "half" && firstConfirmed) { setFirstConfirmed(false); setSecondId(""); setSearch(""); return; }
      setFirstConfirmed(false);
      setFirstId("");
      setSecondId("");
      setStep(2);
      return;
    }
    setSize("");
    setStep(1);
  }

  function add() {
    if (!first || disabled) return;
    if (mode === "half" && !second) return;
    const firstFlavor = first.pizzaFlavor ?? first.name;
    const secondFlavor = second?.pizzaFlavor ?? second?.name;
    const productName = mode === "half" && secondFlavor
      ? `½ ${firstFlavor} + ½ ${secondFlavor} — ${size}`
      : `Pizza ${size} — ${firstFlavor}`;

    onAdd({
      productId: first.id,
      productName,
      unitPrice: finalPrice,
      quantity: 1,
      additions: [],
      note: note.trim(),
      configuration: {
        kind: "pizza",
        mode: mode ?? "whole",
        size,
        ...(mode === "half" && second ? { secondProductId: second.id } : {}),
      },
    });
  }

  const steps = ["Tipo", "Tamanho", "Sabores", "Confirmar"];
  const selectingSecond = mode === "half" && (explicitConfirm ? firstConfirmed : Boolean(firstId) && !secondId);
  const priceExplanation = priceRule === "average" ? "O valor é a média dos dois sabores." : "Cobrado pelo sabor de maior valor.";

  return <div className="store-overlay checkout-overlay" style={admin ? { zIndex: 1000 } : undefined}>
    <section className="checkout-modal !max-w-2xl" role="dialog" aria-modal="true" aria-label="Montar pizza">
      <header>
        <button onClick={back} aria-label="Voltar"><ArrowLeft/></button>
        <div className="min-w-0 flex-1"><p className="eyebrow">MONTE SUA PIZZA</p><h2>Pizza {mode === "half" ? "meio a meio" : mode === "whole" ? "inteira" : ""}</h2></div>
        <button onClick={onClose} aria-label="Fechar"><X/></button>
      </header>

      <div className="border-b border-slate-100 px-5 py-3 sm:px-7">
        <div className="grid grid-cols-4 gap-2">
          {steps.map((label,index) => <div key={label} className="min-w-0">
            <div className={`h-1.5 rounded-full ${step >= index+1 ? "bg-amber-500" : "bg-slate-200"}`}/>
            <small className={`mt-1 block truncate text-[10px] font-bold ${step === index+1 ? "text-slate-900" : "text-slate-400"}`}>{index+1}. {label}</small>
          </div>)}
        </div>
      </div>

      <div className="checkout-body min-h-[420px]">
        {step === 1 && <section>
          <p className="eyebrow">PASSO 1 DE 4</p>
          <h3 className="!text-xl">Como você quer sua pizza?</h3>
          <p className="mt-1 text-sm text-slate-500">Escolha primeiro o formato. Depois você define tamanho e sabor.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <button type="button" onClick={()=>chooseMode("whole")} className="group rounded-2xl border-2 border-slate-200 bg-white p-6 text-left transition hover:border-amber-400 hover:bg-amber-50">
              <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-amber-100 text-amber-700"><Pizza size={30}/></span>
              <strong className="block text-lg text-slate-950">Pizza inteira</strong>
              <span className="mt-1 block text-sm text-slate-500">Escolha um sabor para a pizza toda.</span>
              <span className="mt-5 flex items-center gap-1 text-sm font-bold text-amber-700">Escolher inteira <ChevronRight size={16}/></span>
            </button>
            <button type="button" onClick={()=>chooseMode("half")} className="group rounded-2xl border-2 border-slate-200 bg-white p-6 text-left transition hover:border-amber-400 hover:bg-amber-50">
              <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-amber-100 text-amber-700"><span className="text-2xl font-black">½</span></span>
              <strong className="block text-lg text-slate-950">Pizza meio a meio</strong>
              <span className="mt-1 block text-sm text-slate-500">Combine dois sabores do mesmo tamanho.</span>
              <span className="mt-5 flex items-center gap-1 text-sm font-bold text-amber-700">Escolher meio a meio <ChevronRight size={16}/></span>
            </button>
          </div>
        </section>}

        {step === 2 && <section>
          <p className="eyebrow">PASSO 2 DE 4</p>
          <h3 className="!text-xl">Escolha o tamanho</h3>
          <p className="mt-1 text-sm text-slate-500">No meio a meio, os dois sabores serão sempre do mesmo tamanho.</p>
          {explicitConfirm && sizes.length === 0 && <p className="mt-4 text-sm text-slate-600">Nenhuma pizza disponível no momento.</p>}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {sizes.map((value) => {
              const available = eligibleProducts.filter((product)=>product.pizzaSize===value&&product.status==="available");
              const canChoose = mode !== "half" || priceRule !== "average" || available.some(p=>available.some(q=>p.id!==q.id&&p.categoryId===q.categoryId));
              const minPrice = available.length ? Math.min(...available.map(priceOf)) : 0;
              return <button key={value} type="button" disabled={!canChoose} onClick={()=>chooseSize(value)} className="rounded-2xl border-2 border-slate-200 bg-white p-5 text-left transition hover:border-amber-400 hover:bg-amber-50">
                <strong className="block text-lg text-slate-950">{value}</strong>
                <span className="mt-1 block text-sm text-slate-500">{available.length} sabores disponíveis</span>
                <span className="mt-4 block text-sm font-bold text-amber-700">a partir de {money.format(minPrice)}</span>
              </button>;
            })}
          </div>
        </section>}

        {step === 3 && <section>
          <p className="eyebrow">PASSO 3 DE 4</p>
          <h3 className="!text-xl">{mode === "half" ? (selectingSecond ? "Escolha a 2ª metade" : "Escolha a 1ª metade") : "Escolha o sabor"}</h3>
          {mode === "half" && first && selectingSecond && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"><strong>1ª metade:</strong> {first.pizzaFlavor ?? first.name} · {money.format(priceOf(first))}</div>}
          <label className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"><Search size={17} className="text-slate-400"/><input value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Buscar sabor" className="min-w-0 flex-1 border-0 bg-transparent outline-none"/></label>
          <div className="mt-4 grid max-h-[390px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredProducts.map((product) => {
              const selected = product.id === firstId || product.id === secondId;
              const sameFirst = mode === "half" && (selectingSecond ? (product.id === firstId || (explicitConfirm && product.categoryId !== first?.categoryId)) : (explicitConfirm && !sizeProducts.some(p=>p.id!==product.id&&p.categoryId===product.categoryId)));
              return <button key={product.id} type="button" disabled={sameFirst} onClick={()=>chooseFlavor(product)} className={`rounded-xl border p-4 text-left transition ${selected ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white hover:border-amber-300"} ${sameFirst ? "cursor-not-allowed opacity-45" : ""}`}>
                <div className="flex items-start justify-between gap-3"><strong className="text-sm text-slate-950">{product.pizzaFlavor ?? product.name}</strong>{selected&&<Check size={17} className="shrink-0 text-amber-700"/>}</div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{product.description}</p>
                <div className="mt-3 flex items-center gap-2"><strong className="text-sm text-amber-800">{money.format(priceOf(product))}</strong>{product.promotionalPrice!==undefined&&<del className="text-xs text-slate-400">{money.format(product.price)}</del>}</div>
              </button>;
            })}
          </div>
          {filteredProducts.length === 0 && <p className="mt-4 text-sm text-slate-500">Nenhum sabor encontrado.</p>}
          {mode === "half" && <p className="mt-4 text-xs text-slate-500">{priceExplanation}</p>}
        </section>}

        {step === 4 && first && <section>
          <p className="eyebrow">PASSO 4 DE 4</p>
          <h3 className="!text-xl">Confira sua pizza</h3>
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700"><Pizza size={25}/></span><div className="min-w-0 flex-1">
              <small className="font-bold uppercase tracking-wide text-slate-400">{mode === "half" ? "Meio a meio" : "Inteira"} · {size}</small>
              {mode === "half" && second ? <strong className="mt-1 block text-lg text-slate-950">½ {first.pizzaFlavor ?? first.name} + ½ {second.pizzaFlavor ?? second.name}</strong> : <strong className="mt-1 block text-lg text-slate-950">{first.pizzaFlavor ?? first.name}</strong>}
              <div className="mt-3 text-xl font-black text-amber-800">{money.format(finalPrice)}</div>
              {mode === "half" && second && <small className="mt-1 block text-slate-500">{priceExplanation}</small>}
            </div></div>
          </div>
          <label className="mt-5 block text-sm font-bold text-slate-700">Observação para a cozinha
            <textarea value={note} onChange={(event)=>setNote(event.target.value.slice(0,500))} rows={3} placeholder="Ex.: sem cebola, cortar em 8 pedaços..." className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-amber-400"/>
          </label>
        </section>}
      </div>

      {step === 3 && explicitConfirm && <footer className="!justify-between gap-3">
        <span className="text-sm text-slate-600">{selectingSecond && second ? money.format(finalPrice) : first ? money.format(priceOf(first)) : ""}</span>
        <button type="button" className="store-primary flex-1 sm:flex-none" disabled={disabled || (selectingSecond ? !second : !first)} onClick={()=>{
          if (mode === "half" && !firstConfirmed) { setFirstConfirmed(true); setSearch(""); }
          else setStep(4);
        }}>{selectingSecond ? "OK · Confirmar 2ª metade" : mode === "half" ? "OK · Confirmar 1ª metade" : "OK · Confirmar sabor"}</button>
      </footer>}
      {step === 4 && <footer className="!justify-between gap-3"><button type="button" onClick={back} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700">Alterar sabores</button><button type="button" disabled={disabled || !first || (mode === "half" && !second)} onClick={add} className="store-primary flex-1 sm:flex-none">{admin ? "Adicionar ao pedido" : "Adicionar ao carrinho"} · {money.format(finalPrice)}</button></footer>}
    </section>
  </div>;
}
