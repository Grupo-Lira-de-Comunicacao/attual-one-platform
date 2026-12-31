import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire("/tmp/a1-pw/package.json")("playwright");

const base="http://127.0.0.1:3100";
const config={companyId:"fixture-company",slug:"padaria-conquista",name:"Padaria fictícia",tagline:"Teste isolado",logoText:"PC",coverMessage:"Cardápio fictício",open:true,acceptOrdersWhenClosed:false,openingHours:"Teste",closedMessage:"Fechado",deliveryFee:5,city:"Caçapava",state:"SP",pizzaConfiguratorEnabled:true,pizzaHalfPriceRule:"average"};
const product=(id,pizzaFlavor,pizzaSize,price,promotionalPrice)=>({id,categoryId:"pizza",name:pizzaFlavor+" - "+pizzaSize,description:"Sabor fictício",price,promotionalPrice,trackStock:false,currentStock:0,status:"available",isPizza:true,pizzaFlavor,pizzaSize});
const products=[product("a","Calabresa","Grande",40),product("b","Frango","Grande",55,50.01),product("c","Marguerita","Grande",45),product("d","Calabresa","Média",30)];
const payload={config,categories:[{id:"pizza",name:"Pizzas",description:null,displayOrder:1}],products,deliveryZones:[]};
const browser=await chromium.launch({headless:true});
try {
  for(const [width,height] of [[1280,900],[390,844]]) {
    const page=await browser.newPage({viewport:{width,height},serviceWorkers:"block"});
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==base) return route.abort();
      if(url.pathname==="/api/storefront/padaria-conquista" && route.request().method()==="GET") return route.fulfill({json:payload});
      if(url.pathname.startsWith("/api/")) return route.fulfill({status:404,json:{error:"Fixture: no external API"}});
      return route.continue();
    });
    await page.goto(base+"/loja/pizza-homologacao");
    await page.getByRole("button",{name:/Meio a meio.*2 sabores/}).waitFor();
    assert(await page.getByRole("button",{name:/Pizza inteira.*1 sabor/}).isVisible());
    const dialog=page.getByRole("dialog",{name:"Montar pizza"});
    const buildHalf=async scope=>{
      await scope.getByRole("button",{name:/Meio a meio.*2 sabores/}).click();
      await dialog.getByRole("button",{name:/Grande/}).click();
      assert(await dialog.getByRole("button",{name:/OK · Confirmar 1ª metade/}).isDisabled());
      await dialog.getByRole("button",{name:/Calabresa/}).click();
      await dialog.getByRole("button",{name:/OK · Confirmar 1ª metade/}).click();
      assert(await dialog.getByRole("heading",{name:"Escolha a 2ª metade"}).isVisible());
      assert(await dialog.getByRole("button",{name:/Calabresa/}).isDisabled());
      await dialog.getByRole("button",{name:/Frango/}).click();
      await dialog.getByRole("button",{name:/OK · Confirmar 2ª metade/}).click();
      assert(await dialog.getByText("½ Calabresa + ½ Frango",{exact:true}).isVisible());
      assert(/45,01/.test(await dialog.innerText()));
      const box=await dialog.boundingBox();
      assert(box && box.x>=-1 && box.x+box.width<=width+1,"Dialog overflows viewport");
      await dialog.getByPlaceholder(/sem cebola/).fill("Sem cebola (fixture)");
    };
    await buildHalf(page);
    await dialog.getByRole("button",{name:/Adicionar ao carrinho/}).click();
    await page.getByRole("button",{name:"Abrir carrinho"}).click();
    const cart=page.locator(".cart-drawer");
    await cart.getByText(/½ Calabresa \+ ½ Frango/).waitFor();
    assert(/45,01/.test(await cart.innerText()));
    await page.reload();
    await page.getByRole("button",{name:/Pizza inteira.*1 sabor/}).click();
    await dialog.getByRole("button",{name:/Grande/}).click();
    await dialog.getByRole("button",{name:/Calabresa/}).click();
    await dialog.getByRole("button",{name:/OK · Confirmar sabor/}).click();
    assert(/40,00/.test(await dialog.innerText()));
    await dialog.getByRole("button",{name:/Adicionar ao carrinho/}).click();
    await page.getByRole("button",{name:"Abrir carrinho"}).click();
    assert(/40,00/.test(await page.locator(".cart-drawer").innerText()));
    await page.reload();
    await page.getByRole("button",{name:"Abrir pedido administrativo de teste"}).click();
    const admin=page.getByRole("dialog",{name:"Novo pedido"});
    await buildHalf(admin);
    await dialog.getByRole("button",{name:/Adicionar ao pedido/}).click();
    await admin.getByRole("button",{name:/Salvar pedido/}).click();
    const saved=JSON.parse(await page.getByTestId("saved-items").innerText());
    assert.equal(saved.length,1);
    assert.equal(saved[0].unitPrice,45.01);
    assert.equal(saved[0].configuration.secondProductId,"b");
    assert.equal(saved[0].note,"Sem cebola (fixture)");
    console.log("Browser desktop/mobile fixture passed",width,height);
    await page.close();
  }
}finally{await browser.close();}
