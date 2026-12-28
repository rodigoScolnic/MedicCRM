(() => {
  const STORAGE_KEY = 'mediccrm.dailyBudget.v1';
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(value || 0);
  const localDate = (date = new Date()) => {
    const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');
    return y+'-'+m+'-'+d;
  };
  const expenseCategories = ['Insumos','Alquiler','Servicios','Transporte','Impuestos','Sueldos','Otros'];
  const incomeCategories = ['Venta','Consulta','Servicio','Otro'];
  let currentType = 'income';
  let state = loadState();
  let toastTimer;

  function loadState(){
    try {
      const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');
      return {entries:Array.isArray(saved.entries)?saved.entries.filter(e=>e&&e.id&&Number.isFinite(Number(e.amount))).map(e=>({...e,type:e.type==='expense'?'expense':'income'})):[],products:Array.isArray(saved.products)?saved.products.filter(p=>p&&p.id&&p.name&&Number(p.price)>0):[],goal:Number(saved.goal)||0};
    } catch { return {entries:[],products:[],goal:0}; }
  }
  function saveState(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}
  function totals(entries){
    return entries.reduce((acc,e)=>{if(e.type==='expense')acc.expense+=Number(e.amount);else acc.income+=Number(e.amount);return acc;},{income:0,expense:0});
  }
  function render(){
    const today=localDate();
    const entries=state.entries.filter(e=>e.date===today);
    const sums=totals(entries);
    const balance=sums.income-sums.expense;
    $('todaySales').textContent=money(sums.income);
    $('salesCount').textContent=entries.filter(e=>e.type==='income'&&e.category==='Venta').length+' ventas registradas hoy';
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
    $('category').innerHTML=(income?incomeCategories:expenseCategories).map(v=>'<option value="'+v+'">'+v+'</option>').join('');
    $('saleProductFields').hidden=!(income&&type==='income');
    $('saleProduct').innerHTML='<option value="">Venta sin ítem del catálogo</option>'+state.products.map(p=>'<option value="'+p.id+'">'+escapeHtml(p.name)+' — '+money(p.price)+'</option>').join('');
    $('saleQuantity').value='1';
    $('entryDate').value=localDate();
    $('amount').value='';
    $('note').value='';
    $('formFeedback').textContent='';
    $('movementModal').hidden=false;
    $('amount').focus();
    $('dropdownMenu').classList.remove('open');
    $('menuToggle').setAttribute('aria-expanded','false');
  }
  function escapeHtml(value){return String(value).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));}
  function closeForm(){
    $('movementModal').hidden=true;
    $('movementForm').reset();
  }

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
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeForm();$('dropdownMenu').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');}});
  document.addEventListener('click',event=>{
    if(!$('dropdownMenu').contains(event.target)&&!$('menuToggle').contains(event.target)){
      $('dropdownMenu').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');
    }
  });
  $('saleProduct').addEventListener('change',()=>{const p=state.products.find(x=>x.id===$('saleProduct').value);if(p){$('amount').value=(p.price*Number($('saleQuantity').value||1)).toFixed(2);$('category').value='Venta';$('note').value=p.name;}});
  $('saleQuantity').addEventListener('input',()=>{const p=state.products.find(x=>x.id===$('saleProduct').value);if(p)$('amount').value=(p.price*Number($('saleQuantity').value||1)).toFixed(2);});
  $('movementForm').addEventListener('submit',event=>{
    event.preventDefault();
    const amount=Number($('amount').value),date=$('entryDate').value;
    if(!Number.isFinite(amount)||amount<=0){$('formFeedback').textContent='Ingresá un importe mayor a cero.';return;}
    if(!date){$('formFeedback').textContent='Elegí una fecha válida.';return;}
    const id=window.crypto?.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
    const category=$('category').value;
    const selectedProduct=state.products.find(p=>p.id===$('saleProduct').value);
    const quantity=Math.max(1,Number($('saleQuantity').value)||1);
    state.entries.push({id,type:currentType,amount:Math.round(amount*100)/100,category,note:$('note').value.trim(),productId:selectedProduct?.id||null,quantity:currentType==='income'&&selectedProduct?quantity:undefined,date,createdAt:new Date().toISOString()});
    saveState();closeForm();render();
    showToast((currentType==='income'?'Ingreso':'Gasto')+' registrado correctamente.');
  });
  function renderCatalog(){
    $('catalogList').innerHTML=state.products.length?state.products.map(p=>'<div class="catalog-item"><div><strong>'+escapeHtml(p.name)+'</strong><span>'+money(p.price)+'</span></div><div class="catalog-actions"><button type="button" data-edit-product="'+p.id+'">Editar</button><button type="button" class="delete-product" data-delete-product="'+p.id+'">Eliminar</button></div></div>').join(''):'<div class="catalog-empty">Todavía no hay ítems. Agregá el primero arriba.</div>';
  }
  function openCatalog(){renderCatalog();$('catalogModal').hidden=false;$('productName').focus();$('dropdownMenu').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');}
  $('openCatalog').addEventListener('click',openCatalog);
  $('closeCatalog').addEventListener('click',()=>$('catalogModal').hidden=true);
  $('catalogModal').addEventListener('click',event=>{if(event.target===$('catalogModal'))$('catalogModal').hidden=true;});
  $('catalogForm').addEventListener('submit',event=>{event.preventDefault();const name=$('productName').value.trim(),price=Number($('productPrice').value);if(!name||!Number.isFinite(price)||price<=0)return;const editId=$('catalogForm').dataset.editId; if(editId){const p=state.products.find(x=>x.id===editId);if(p){p.name=name;p.price=Math.round(price*100)/100;}}else{state.products.push({id:window.crypto?.randomUUID?crypto.randomUUID():String(Date.now()),name,price:Math.round(price*100)/100});}delete $('catalogForm').dataset.editId;$('catalogForm').reset();$('saveProduct').textContent='Agregar al catálogo';saveState();renderCatalog();showToast('Catálogo actualizado.');});
  $('catalogList').addEventListener('click',event=>{const edit=event.target.closest('[data-edit-product]'),del=event.target.closest('[data-delete-product]');if(edit){const p=state.products.find(x=>x.id===edit.dataset.editProduct);if(!p)return;$('productName').value=p.name;$('productPrice').value=p.price;$('catalogForm').dataset.editId=p.id;$('saveProduct').textContent='Guardar cambios';$('productName').focus();}if(del){const p=state.products.find(x=>x.id===del.dataset.deleteProduct);if(!p)return;if(!confirm('¿Eliminar "'+p.name+'" del catálogo? Las ventas ya registradas se conservan.'))return;state.products=state.products.filter(x=>x.id!==p.id);saveState();renderCatalog();showToast('Ítem eliminado.');}});
  render();
})();