(() => {
  const STORAGE_KEY = 'mediccrm.dailyBudget.v1';
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(value || 0);
  const localDate = (date = new Date()) => {
    const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');
    return y+'-'+m+'-'+d;
  };
  let currentType = 'income';
  let state = loadState();
  let toastTimer;

  function loadState(){
    try {
      const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');
      return {entries:Array.isArray(saved.entries)?saved.entries.filter(e=>e&&e.id&&Number.isFinite(Number(e.amount))).map(e=>({...e,type:e.type==='expense'?'expense':'income'})):[],products:Array.isArray(saved.products)?saved.products.filter(p=>p&&p.id&&p.name&&Number(p.price)>0):[],goal:Number(saved.goal)||0};
    } catch { return {entries:[],goal:0}; }
  }
  function saveState(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}
  function renderCatalog(){
    const list=$('catalogList');
    list.replaceChildren();
    if(!state.products.length){const empty=document.createElement('p');empty.className='catalog-empty';empty.textContent='Todavía no agregaste productos.';list.append(empty);}
    state.products.forEach(product=>{
      const item=document.createElement('div');item.className='catalog-item';
      const info=document.createElement('div');const name=document.createElement('strong');name.textContent=product.name;const price=document.createElement('span');price.textContent=money(product.price);info.append(name,price);
      const actions=document.createElement('div');actions.className='catalog-actions';
      const edit=document.createElement('button');edit.type='button';edit.textContent='Editar';edit.addEventListener('click',()=>{const nameValue=prompt('Nombre del producto:',product.name);if(nameValue===null)return;const priceValue=prompt('Precio:',String(product.price));if(priceValue===null)return;const priceNumber=Number(priceValue);if(!nameValue.trim()||!Number.isFinite(priceNumber)||priceNumber<=0){showToast('Ingresá un nombre y un precio válido.');return;}product.name=nameValue.trim();product.price=priceNumber;saveState();renderCatalog();fillProductOptions();});
      const remove=document.createElement('button');remove.type='button';remove.className='delete-product';remove.textContent='Eliminar';remove.addEventListener('click',()=>{if(!confirm('¿Eliminar '+product.name+' de la lista?'))return;state.products=state.products.filter(p=>p.id!==product.id);saveState();renderCatalog();fillProductOptions();});
      actions.append(edit,remove);item.append(info,actions);list.append(item);
    });
  }
  function fillProductOptions(){
    const select=$('saleProduct');const selected=select.value;select.replaceChildren(new Option('Seleccioná un producto',''));
    state.products.forEach(product=>select.add(new Option(product.name+' — '+money(product.price),product.id)));
    if(state.products.some(p=>p.id===selected))select.value=selected;
    updateSaleAmount();
  }
  function updateSaleAmount(){
    if(currentType!=='income')return;
    const product=state.products.find(p=>p.id===$('saleProduct').value);const quantity=Math.max(1,Number($('saleQuantity').value)||1);
    $('amount').value=product?String(Math.round(product.price*quantity*100)/100):'';
    $('salePriceHint').textContent=product?money(product.price)+' por unidad · Total: '+money(product.price*quantity):'Elegí un producto para calcular el total.';
  }
  function totals(entries){
    return entries.reduce((acc,e)=>{if(e.type==='expense')acc.expense+=Number(e.amount);else acc.income+=Number(e.amount);return acc;},{income:0,expense:0});
  }
  function renderDailySales(){
    const list=$('dailySalesList');
    list.replaceChildren();
    const sales=state.entries.filter(e=>e.type==='income');
    if(!sales.length){
      const empty=document.createElement('p');empty.className='catalog-empty';empty.textContent='Todavía no hay ventas registradas.';list.append(empty);return;
    }
    const grouped=sales.reduce((groups,sale)=>{
      (groups[sale.date] ||= []).push(sale);return groups;
    },{});
    Object.keys(grouped).sort((a,b)=>b.localeCompare(a)).forEach(date=>{
      const daySales=grouped[date];
      const total=daySales.reduce((sum,sale)=>sum+Number(sale.amount),0);
      const card=document.createElement('article');card.className='daily-sales-card';
      const heading=document.createElement('div');heading.className='daily-sales-heading';
      const dateLabel=document.createElement('strong');
      const parsed=new Date(date+'T12:00:00');
      dateLabel.textContent=new Intl.DateTimeFormat('es-AR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(parsed);
      const amount=document.createElement('strong');amount.className='daily-sales-total';amount.textContent=money(total);
      heading.append(dateLabel,amount);
      const count=document.createElement('p');count.className='daily-sales-count';count.textContent=daySales.length+' '+(daySales.length===1?'venta':'ventas');
      const details=document.createElement('div');details.className='daily-sales-details';
      daySales.forEach(sale=>{
        const line=document.createElement('div');line.className='daily-sales-line';
        const info=document.createElement('span');
        const product=document.createElement('strong');product.textContent=(sale.quantity||1)+' × '+(sale.product||'Venta');
        info.append(product);
        if(sale.note){const note=document.createElement('small');note.textContent=sale.note;info.append(note);}
        const value=document.createElement('strong');value.textContent=money(sale.amount);
        line.append(info,value);details.append(line);
      });
      card.append(heading,count,details);list.append(card);
    });
  }
  function render(){
    const today=localDate();
    const entries=state.entries.filter(e=>e.date===today);
    const sums=totals(entries);
    const balance=sums.income-sums.expense;
    $('todaySales').textContent=money(sums.income);
    $('salesCount').textContent=entries.filter(e=>e.type==='income').length+' ventas registradas hoy';
    $('todayIncome').textContent=money(sums.income);
    $('todayExpenses').textContent=money(sums.expense);
    $('todayBalance').textContent=(balance<0?'−':'')+money(Math.abs(balance));
    $('todayBalance').classList.toggle('negative',balance<0);
    $('todayDate').textContent=new Intl.DateTimeFormat('es-AR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
  }
  function showToast(message){
    const el=$('toast');el.textContent=message;el.classList.add('show');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2500);
  }
  function openForm(type){
    currentType=type;
    const income=type==='income';
    $('modalEyebrow').textContent=income?'REGISTRAR INGRESO':'REGISTRAR GASTO';
    $('modalTitle').textContent=income?'Registrar venta':'Agregar gasto';
    $('saveMovement').textContent=income?'Guardar ingreso':'Guardar gasto';
    $('productField').hidden=!income;
    $('saleQuantity').value='1';
    fillProductOptions();
    $('entryDate').value=localDate();
    $('amount').value='';
    $('amount').readOnly=income;
    $('note').value='';
    $('formFeedback').textContent='';
    $('movementModal').hidden=false;
    if(!income)$('amount').focus();
    $('dropdownMenu').classList.remove('open');
    $('menuToggle').setAttribute('aria-expanded','false');
  }
  function escapeHtml(value){return String(value).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));}
  function closeForm(){
    $('movementModal').hidden=true;
    $('movementForm').reset();
  }

  $('navHome').addEventListener('click',()=>{window.scrollTo({top:0,behavior:'smooth'});$('navHome').classList.add('active');$('navDailySales').classList.remove('active');$('navProducts').classList.remove('active');});
  $('navDailySales').addEventListener('click',()=>{$('dailySalesModal').hidden=false;renderDailySales();$('navHome').classList.remove('active');$('navDailySales').classList.add('active');$('navProducts').classList.remove('active');});
  $('closeDailySales').addEventListener('click',()=>$('dailySalesModal').hidden=true);
  $('dailySalesModal').addEventListener('click',event=>{if(event.target===$('dailySalesModal'))$('dailySalesModal').hidden=true;});
  $('navProducts').addEventListener('click',()=>{$('catalogModal').hidden=false;renderCatalog();$('newProductName').focus();$('navHome').classList.remove('active');$('navDailySales').classList.remove('active');$('navProducts').classList.add('active');});
  $('openCatalog').addEventListener('click',()=>{$('catalogModal').hidden=false;$('dropdownMenu').classList.remove('open');renderCatalog();$('newProductName').focus();});
  $('closeCatalog').addEventListener('click',()=>$('catalogModal').hidden=true);
  $('catalogModal').addEventListener('click',event=>{if(event.target===$('catalogModal'))$('catalogModal').hidden=true;});
  $('productForm').addEventListener('submit',event=>{event.preventDefault();const name=$('newProductName').value.trim();const price=Number($('newProductPrice').value);if(!name||!Number.isFinite(price)||price<=0)return;state.products.push({id:window.crypto?.randomUUID?crypto.randomUUID():String(Date.now())+Math.random(),name,price:Math.round(price*100)/100});saveState();$('productForm').reset();renderCatalog();fillProductOptions();showToast('Producto agregado a la lista.');});
  $('saleProduct').addEventListener('change',updateSaleAmount);
  $('saleQuantity').addEventListener('input',updateSaleAmount);
  $('menuToggle').addEventListener('click',()=>{
    const open=$('dropdownMenu').classList.toggle('open');
    $('menuToggle').setAttribute('aria-expanded',String(open));
  });
  $('dropdownMenu').addEventListener('click',event=>{
    const button=event.target.closest('[data-open-form]');
    if(button)openForm(button.dataset.openForm);
  });
  $('registerSale').addEventListener('click',()=>openForm('income'));
  $('closeModal').addEventListener('click',closeForm);
  $('movementModal').addEventListener('click',event=>{if(event.target===$('movementModal'))closeForm();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeForm();$('dailySalesModal').hidden=true;$('dropdownMenu').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');}});
  document.addEventListener('click',event=>{
    if(!$('dropdownMenu').contains(event.target)&&!$('menuToggle').contains(event.target)){
      $('dropdownMenu').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');
    }
  });
  $('movementForm').addEventListener('submit',event=>{
    event.preventDefault();
    const amount=Number($('amount').value),date=$('entryDate').value;
    if(!Number.isFinite(amount)||amount<=0){$('formFeedback').textContent='Ingresá un importe mayor a cero.';return;}
    if(!date){$('formFeedback').textContent='Elegí una fecha válida.';return;}
    if(currentType==='income'&&!state.products.some(p=>p.id===$('saleProduct').value)){$('formFeedback').textContent='Primero seleccioná un producto de la lista.';return;}
    const id=window.crypto?.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
    state.entries.push({id,type:currentType,amount:Math.round(amount*100)/100,product:currentType==='income'?(state.products.find(p=>p.id===$('saleProduct').value)?.name||''):'',quantity:currentType==='income'?Math.max(1,Number($('saleQuantity').value)||1):1,note:$('note').value.trim(),date,createdAt:new Date().toISOString()});
    saveState();closeForm();render();
    showToast((currentType==='income'?'Ingreso':'Gasto')+' registrado correctamente.');
  });
  render();
})();