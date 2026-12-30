(() => {
  const STORAGE_KEY = 'mediccrm.dailyBudget.v1';
  let currentProfessional = '';
  const supabaseClient = window.supabase?.createClient(
    'https://gnzbbldpvkkoqhidetsf.supabase.co',
    'sb_publishable_u9mARZM00ZBbHPUVBzF6mg_KdHN84GD',
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
  );
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(value || 0);
  const localDate = (date = new Date()) => {
    const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');
    return y+'-'+m+'-'+d;
  };
  let currentType = 'income';
  let editingEntryId = null;
  let editingProductId = null;
  let state = loadState();
  let toastTimer;

  function loadState(){
    try {
      const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');
      return {entries:Array.isArray(saved.entries)?saved.entries.filter(e=>e&&e.id&&Number.isFinite(Number(e.amount))).map(e=>({...e,type:e.type==='expense'?'expense':'income'})):[],products:Array.isArray(saved.products)?saved.products.filter(p=>p&&p.id&&p.name&&Number(p.price)>0):[],clinicalHistories:Array.isArray(saved.clinicalHistories)?saved.clinicalHistories:[],goal:Number(saved.goal)||0};
    } catch { return {entries:[],products:[],clinicalHistories:[],goal:0}; }
  }
  function saveState(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}
  function renderCatalog(){
    const list=$('catalogList');
    list.replaceChildren();
    $('productCount').textContent=state.products.length+' producto'+(state.products.length===1?'':'s');
    if(!state.products.length){const empty=document.createElement('p');empty.className='catalog-empty';empty.textContent='Todavía no agregaste productos.';list.append(empty);}
    state.products.forEach(product=>{
      const item=document.createElement('div');item.className='catalog-card';
      const info=document.createElement('div');const name=document.createElement('strong');name.textContent=product.name;const price=document.createElement('span');price.textContent=money(product.price);info.append(name,price);
      const actions=document.createElement('div');actions.className='catalog-actions movement-actions';
      const menuButton=document.createElement('button');menuButton.type='button';menuButton.className='movement-menu-toggle';menuButton.textContent='⋮';menuButton.setAttribute('aria-label','Opciones del producto');menuButton.setAttribute('aria-expanded','false');
      const actionMenu=document.createElement('div');actionMenu.className='movement-action-menu';actionMenu.hidden=true;
      const addAction=(label,className,handler)=>{
        const button=document.createElement('button');button.type='button';button.className=className||'';button.textContent=label;
        button.addEventListener('click',()=>{actionMenu.hidden=true;actionMenu.remove();menuButton.setAttribute('aria-expanded','false');handler();});
        actionMenu.append(button);
      };
      addAction('Editar','',()=>openEditProduct(product));
      addAction('Eliminar','delete-movement',()=>{if(!confirm('¿Eliminar '+product.name+' de la lista?'))return;state.products=state.products.filter(p=>p.id!==product.id);saveState();renderCatalog();fillProductOptions();});
      menuButton.addEventListener('click',()=>{
        const shouldOpen=actionMenu.hidden;
        document.querySelectorAll('.movement-action-menu').forEach(menu=>{menu.hidden=true;menu.remove();});
        document.querySelectorAll('.movement-menu-toggle').forEach(button=>button.setAttribute('aria-expanded','false'));
        if(shouldOpen){
          const rect=menuButton.getBoundingClientRect();
          actionMenu.hidden=false;
          actionMenu.style.cssText='position:fixed!important;display:block!important;visibility:visible!important;z-index:2147483647!important;min-width:154px;background:#fff;border:1px solid #e5ddf3;border-radius:10px;padding:5px;box-shadow:0 10px 28px #30204420;text-align:left;';
          document.body.appendChild(actionMenu);
          const menuRect=actionMenu.getBoundingClientRect();
          actionMenu.style.top=Math.max(8,Math.min(rect.bottom+5,window.innerHeight-menuRect.height-8))+'px';
          actionMenu.style.left=Math.max(8,Math.min(rect.right-menuRect.width,window.innerWidth-menuRect.width-8))+'px';
          menuButton.setAttribute('aria-expanded','true');
        }else{actionMenu.hidden=true;actionMenu.remove();menuButton.setAttribute('aria-expanded','false');}
      });
      actions.append(menuButton,actionMenu);item.append(info,actions);list.append(item);
    });
  }

  let clinicalStep=0;
  let editingClinicalHistoryId=null;
  function calculateClinicalAge(){
    const value=$('clinicalBirthDate').value;
    if(!value){$('clinicalAge').value='';return;}
    const birth=new Date(value+'T12:00:00');
    const today=new Date();
    let age=today.getFullYear()-birth.getFullYear();
    if(today.getMonth()<birth.getMonth()||(today.getMonth()===birth.getMonth()&&today.getDate()<birth.getDate()))age--;
    $('clinicalAge').value=age>=0?String(age):'';
  }
  function renderClinicalStep(){
    document.querySelectorAll('.clinical-form-step').forEach((step,index)=>{step.hidden=index!==clinicalStep;});
    $('clinicalStepLabel').textContent='Paso '+(clinicalStep+1)+' de 4';
    $('clinicalStepProgress').style.width=((clinicalStep+1)*25)+'%';
    $('clinicalStepBack').hidden=clinicalStep===0;
    $('clinicalStepNext').hidden=clinicalStep===3;
    $('clinicalStepSave').hidden=clinicalStep!==3;
    $('clinicalHistoryFeedback').textContent='';
  }
  function renderClinicalHistories(){
    const list=$('clinicalHistoriesList');
    if(!list)return;
    list.replaceChildren();
    const histories=state.clinicalHistories||[];
    const query=($('clinicalPatientSearch')?.value||'').trim().toLocaleLowerCase('es');
    const normalized=value=>String(value??'').toLocaleLowerCase('es').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
    const filtered=histories.filter(patient=>[patient.fullName,patient.dni].some(value=>normalized(value).includes(normalized(query))));
    $('clinicalHistoryCount').textContent=query?filtered.length+' de '+histories.length+' registros':histories.length+' registro'+(histories.length===1?'':'s');
    if(!filtered.length){
      const empty=document.createElement('p');empty.className='clinical-histories-empty';empty.textContent=query?'No se encontraron pacientes con esa búsqueda.':'Todavía no hay historias clínicas cargadas.';list.append(empty);return;
    }
    filtered.slice().reverse().forEach(patient=>{
      const card=document.createElement('article');card.className='clinical-history-card';
      const top=document.createElement('div');top.className='clinical-history-card-top';
      const heading=document.createElement('div');heading.className='clinical-history-card-heading';
      const name=document.createElement('strong');name.textContent=patient.fullName;
      const dni=document.createElement('span');dni.textContent='DNI '+patient.dni;
      heading.append(name,dni);
      const menuWrap=document.createElement('div');menuWrap.className='clinical-history-actions';
      const menuButton=document.createElement('button');menuButton.type='button';menuButton.className='clinical-history-menu-toggle';menuButton.textContent='⋮';menuButton.setAttribute('aria-label','Opciones de '+patient.fullName);menuButton.setAttribute('aria-expanded','false');
      const menu=document.createElement('div');menu.className='clinical-history-menu';menu.hidden=true;
      const edit=document.createElement('button');edit.type='button';edit.textContent='Editar';edit.addEventListener('click',()=>{menu.hidden=true;openEditClinicalHistory(patient);});
      const remove=document.createElement('button');remove.type='button';remove.textContent='Borrar';remove.className='danger';remove.addEventListener('click',()=>{
        if(!window.confirm('¿Querés borrar la historia clínica de '+patient.fullName+'? Esta acción no se puede deshacer.'))return;
        const previous=state.clinicalHistories.slice();
        state.clinicalHistories=state.clinicalHistories.filter(item=>item.id!==patient.id);
        try{saveState();renderClinicalHistories();showToast('Historia clínica eliminada.');}
        catch(error){state.clinicalHistories=previous;showToast('No se pudo borrar la historia clínica.');}
      });
      const complete=document.createElement('button');complete.type='button';complete.textContent='Completar historia clínica';complete.addEventListener('click',()=>{menu.hidden=true;openCompleteClinicalHistory(patient);});
      menu.append(complete,edit,remove);
      menuButton.addEventListener('click',()=>{
        const willOpen=menu.hidden;
        list.querySelectorAll('.clinical-history-menu').forEach(other=>{other.hidden=true;});
        list.querySelectorAll('.clinical-history-menu-toggle').forEach(other=>other.setAttribute('aria-expanded','false'));
        menu.hidden=!willOpen;menuButton.setAttribute('aria-expanded',String(willOpen));
      });
      const details=document.createElement('p');
      details.textContent=[patient.age!==''&&patient.age!==null?patient.age+' años':'',patient.city,patient.coverage,patient.plan].filter(Boolean).join(' · ');
      const openButton=document.createElement('button');openButton.type='button';openButton.className='clinical-history-open-button';openButton.setAttribute('aria-label','Ver historia clínica completa de '+patient.fullName);
      openButton.append(heading,details);openButton.addEventListener('click',()=>openCompleteClinicalHistory(patient,true));
      menuWrap.append(menuButton,menu);top.append(openButton,menuWrap);
      card.append(top);list.append(card);
    });
  }
  let completingClinicalHistoryId=null;
  function formatClinicalRecordDate(value){
    const date=new Date(value);
    return date.toLocaleString('es-AR',{dateStyle:'long',timeStyle:'short'});
  }
  function renderClinicalRecords(patient){
    const list=$('clinicalRecordsList');list.replaceChildren();
    const records=Array.isArray(patient.records)?patient.records:[];
    if(!records.length){const empty=document.createElement('p');empty.className='clinical-record-empty';empty.textContent='Todavía no hay registros de atención.';list.append(empty);return;}
    records.slice().reverse().forEach(record=>{
      const item=document.createElement('article');item.className='clinical-record-item';
      const meta=document.createElement('div');meta.className='clinical-record-meta';
      const date=document.createElement('strong');date.textContent=formatClinicalRecordDate(record.createdAt);
      const professional=document.createElement('span');professional.textContent='Profesional: '+(record.professional||'No identificado');
      meta.append(date,professional);
      const body=document.createElement('p');body.textContent=record.text;
      item.append(meta,body);list.append(item);
    });
  }
  function openCompleteClinicalHistory(patient,readOnly=false){
    completingClinicalHistoryId=patient.id;
    $('completeClinicalPatientName').textContent=patient.fullName+' · DNI '+patient.dni;
    const detailRows=[['Nombre y apellido',patient.fullName],['DNI',patient.dni],['Email',patient.email],['Fecha de nacimiento',patient.birthDate],['Edad',patient.age!==''&&patient.age!==null?patient.age+' años':''],['Género',patient.gender],['Domicilio',patient.address],['Localidad',patient.city],['Teléfono',patient.phone],['Cobertura de salud',patient.coverage],['Plan',patient.plan],['Número de afiliado',patient.memberNumber]];
    const detailBox=$('clinicalPatientDetails');detailBox.replaceChildren();
    detailRows.forEach(([label,value])=>{const item=document.createElement('div');item.className='clinical-patient-detail';const caption=document.createElement('span');caption.textContent=label;const content=document.createElement('strong');content.textContent=value||'—';item.append(caption,content);detailBox.append(item);});
    $('clinicalPersonalHistory').value=patient.personalHistory||'';
    $('clinicalUsualMedication').value=patient.usualMedication||'';
    $('clinicalNotes').value=patient.notes||'';
    const editableBackground=$('clinicalEditableBackground');
    const readOnlyBackground=$('clinicalBackgroundReadOnly');
    editableBackground.hidden=readOnly;
    readOnlyBackground.hidden=!readOnly;
    readOnlyBackground.replaceChildren();
    if(readOnly){
      [['Antecedentes personales',patient.personalHistory],['Medicación habitual',patient.usualMedication],['Notas',patient.notes]].forEach(([label,value])=>{
        const item=document.createElement('div');item.className='clinical-background-readonly-item';
        const title=document.createElement('strong');title.textContent=label;
        const content=document.createElement('p');content.textContent=value||'Sin información registrada.';
        item.append(title,content);readOnlyBackground.append(item);
      });
    }
    $('saveClinicalBackground').hidden=readOnly;
    $('clinicalNewRecord').value='';
    $('clinicalRecordFeedback').textContent='';
    renderClinicalRecords(patient);
    $('completeClinicalHistoryModal').hidden=false;
    document.body.classList.add('clinical-fullscreen-open');
  }
  function closeCompleteClinicalHistory(){
    $('completeClinicalHistoryModal').hidden=true;
    completingClinicalHistoryId=null;
    document.body.classList.remove('clinical-fullscreen-open');
  }
  function saveClinicalBackground(){
    const patient=state.clinicalHistories.find(item=>item.id===completingClinicalHistoryId);
    if(!patient)return;
    const previous={personalHistory:patient.personalHistory,usualMedication:patient.usualMedication,notes:patient.notes};
    patient.personalHistory=$('clinicalPersonalHistory').value.trim();
    patient.usualMedication=$('clinicalUsualMedication').value.trim();
    patient.notes=$('clinicalNotes').value.trim();
    try{saveState();showToast('Historia clínica actualizada.');}
    catch(error){Object.assign(patient,previous);showToast('No se pudieron guardar los cambios.');}
  }
  function addClinicalRecord(){
    const patient=state.clinicalHistories.find(item=>item.id===completingClinicalHistoryId);
    const value=$('clinicalNewRecord').value.trim();
    if(!patient||!value){$('clinicalRecordFeedback').textContent='Escribí el registro de atención antes de agregarlo.';return;}
    const previous=Array.isArray(patient.records)?patient.records.slice():[];
    const professional=currentProfessional||'Profesional';
    patient.records=[...previous,{id:window.crypto?.randomUUID?crypto.randomUUID():String(Date.now()),text:value,createdAt:new Date().toISOString(),professional}];
    try{saveState();$('clinicalNewRecord').value='';$('clinicalRecordFeedback').textContent='Registro agregado.';renderClinicalRecords(patient);}
    catch(error){patient.records=previous;$('clinicalRecordFeedback').textContent='No se pudo guardar el registro.';}
  }

  function openClinicalHistoryModal(){
    editingClinicalHistoryId=null;
    $('clinicalHistoryForm').reset();
    $('clinicalHistoryModalTitle').textContent='Nueva historia clínica';
    $('clinicalStepSave').textContent='Guardar historia';
    clinicalStep=0;
    $('clinicalHistoryFeedback').textContent='';
    calculateClinicalAge();
    renderClinicalStep();
    $('clinicalHistoryModal').hidden=false;
    $('clinicalFullName').focus();
  }
  function openEditClinicalHistory(patient){
    editingClinicalHistoryId=patient.id;
    $('clinicalHistoryForm').reset();
    $('clinicalHistoryModalTitle').textContent='Editar historia clínica';
    $('clinicalStepSave').textContent='Guardar cambios';
    ['fullName','dni','email','birthDate','gender','address','city','phone','coverage','plan','memberNumber'].forEach(key=>{
      const field=$('clinical'+key.charAt(0).toUpperCase()+key.slice(1));
      if(field)field.value=patient[key]??'';
    });
    calculateClinicalAge();
    clinicalStep=0;renderClinicalStep();
    $('clinicalHistoryModal').hidden=false;
    $('clinicalFullName').focus();
  }
  function closeClinicalHistoryModal(){
    $('clinicalHistoryModal').hidden=true;
    $('clinicalHistoryForm').reset();
    $('clinicalHistoryModalTitle').textContent='Nueva historia clínica';
    $('clinicalStepSave').textContent='Guardar historia';
    editingClinicalHistoryId=null;
    clinicalStep=0;
  }
  function addClinicalTestHistories(){
    const existing=state.clinicalHistories.filter(patient=>patient.isDemo).length;
    if(existing>=50){showToast('Ya están cargadas las 50 historias de prueba.');return;}
    const firstNames=['Sofía','Mateo','Valentina','Benjamín','Camila','Joaquín','Martina','Tomás','Lucía','Santiago'];
    const lastNames=['Gómez','Pérez','Rodríguez','Fernández','López','Martínez','García','Sánchez','Romero','Torres'];
    const cities=['Villa Ballester','San Martín','San Andrés','Villa Bosch','Caseros','Munro','Florida','San Isidro','Boulogne','Vicente López'];
    const coverages=['OSDE','Swiss Medical','Galeno','Medifé','Hospital Italiano'];
    const today=new Date();
    const generated=[];
    for(let i=existing;i<50;i++){
      const birth=new Date(today.getFullYear()-(18+(i%55)),i%12,(i%27)+1);
      const date=birth.getFullYear()+'-'+String(birth.getMonth()+1).padStart(2,'0')+'-'+String(birth.getDate()).padStart(2,'0');
      const first=firstNames[i%firstNames.length],last=lastNames[Math.floor(i/firstNames.length)%lastNames.length];
      generated.push({id:'demo-clinical-'+(i+1),fullName:first+' '+last+' (PRUEBA '+String(i+1).padStart(2,'0')+')',dni:String(99000000+i),email:'paciente.prueba.'+(i+1)+'@example.com',birthDate:date,age:'',gender:i%2?'Femenino':'Masculino',address:'Calle ficticia '+(100+i),city:cities[i%cities.length],phone:'110000'+String(1000+i),coverage:coverages[i%coverages.length],plan:'Plan de prueba '+(i%4+1),memberNumber:'DEMO-'+String(i+1).padStart(4,'0'),createdAt:new Date().toISOString(),isDemo:true});
      const birthDate=new Date(date+'T12:00:00');let age=today.getFullYear()-birthDate.getFullYear();if(today.getMonth()<birthDate.getMonth()||(today.getMonth()===birthDate.getMonth()&&today.getDate()<birthDate.getDate()))age--;generated[generated.length-1].age=String(age);
    }
    const previous=state.clinicalHistories.slice();
    state.clinicalHistories=[...state.clinicalHistories,...generated];
    try{saveState();renderClinicalHistories();showToast('Se agregaron 50 historias clínicas ficticias.');}
    catch(error){state.clinicalHistories=previous;showToast('No se pudieron cargar los datos de prueba.');}
  }

  function openEditProduct(product){
    editingProductId=product.id;
    $('editProductName').value=product.name;
    $('editProductPrice').value=String(product.price);
    $('productFormFeedback').textContent='';
    $('productEditModal').hidden=false;
    $('editProductName').focus();
  }
  function closeProductModal(){
    $('productEditModal').hidden=true;
    $('productEditForm').reset();
    editingProductId=null;
  }
  function fillProductOptions(){
    const select=$('saleProduct');const selected=select.value;select.replaceChildren(new Option('Seleccioná un producto',''));
    state.products.forEach(product=>select.add(new Option(product.name+' — '+money(product.price),product.id)));
    if(state.products.some(p=>p.id===selected))select.value=selected;
    updateSaleAmount();
  }
  function updateSaleAmount(){
    if(currentType!=='income')return;
    const previousTotal=Number($('amount').value)||0;
    const previousPaid=$('paidAmount').value===''?null:Number($('paidAmount').value);
    const product=state.products.find(p=>p.id===$('saleProduct').value);const quantity=Math.max(1,Number($('saleQuantity').value)||1);
    const total=product?Math.round(product.price*quantity*100)/100:0;
    $('amount').value=product?String(total):'';
    $('salePriceHint').textContent=product?money(product.price)+' por unidad · Total: '+money(total):'Elegí un producto para calcular el total.';
    if(product&&(previousPaid===null||(previousTotal>0&&previousPaid===previousTotal)))$('paidAmount').value=String(total);
    const paid=Number($('paidAmount').value||0);
    $('debtPreview').textContent='Saldo pendiente: '+money(Math.max(0,total-paid));
  }
  function totals(entries){
    return entries.reduce((acc,e)=>{if(e.type==='expense')acc.expense+=Number(e.amount);else acc.income+=Number(e.amount);return acc;},{income:0,expense:0});
  }
  let selectedSalesDate=localDate();
  let selectedDebtorsDate=localDate();
  function renderDailySales(){
    const tabs=$('dailyDateTabs');
    const list=$('dailySalesList');
    tabs.replaceChildren();
    const year=new Date().getFullYear();
    const movements=state.entries;
    const grouped=movements.reduce((groups,movement)=>{(groups[movement.date] ||= []).push(movement);return groups;},{});
    const dates=[];
    for(let month=0;month<12;month++){
      const days=new Date(year,month+1,0).getDate();
      for(let day=1;day<=days;day++){
        const date=year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');
        dates.push(date);
      }
    }
    if(!dates.includes(selectedSalesDate))selectedSalesDate=dates[0];
    dates.forEach(date=>{
      const parsed=new Date(date+'T12:00:00');
      const button=document.createElement('button');
      button.type='button';button.className='daily-date-tab'+(date===selectedSalesDate?' active':'');
      button.textContent=new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short'}).format(parsed);
      button.setAttribute('aria-pressed',String(date===selectedSalesDate));
      button.addEventListener('click',()=>{selectedSalesDate=date;renderDailySales();});
      tabs.append(button);
    });
    renderDebtors();
    const daySales=grouped[selectedSalesDate]||[];
    list.replaceChildren();
    const tableWrap=document.createElement('div');tableWrap.className='daily-table-wrap';
    const table=document.createElement('table');table.className='daily-sales-table';
    const thead=document.createElement('thead');const headRow=document.createElement('tr');
    ['Cliente / Motivo','Producto','Total','Acciones'].forEach(label=>{const th=document.createElement('th');th.textContent=label;headRow.append(th);});
    thead.append(headRow);table.append(thead);
    const tbody=document.createElement('tbody');
    if(!daySales.length){
      const row=document.createElement('tr');const cell=document.createElement('td');cell.colSpan=4;cell.className='daily-table-empty';cell.textContent='No hay movimientos registrados para este día.';row.append(cell);tbody.append(row);
    } else {
      daySales.forEach(sale=>{
        const row=document.createElement('tr');
        const isExpense=sale.type==='expense';
        const saleTotal=Number(sale.totalAmount??sale.amount);
        const paid=Number(sale.paidAmount??saleTotal);
        const debt=isExpense?0:Math.max(0,saleTotal-paid);
        if(isExpense)row.className='daily-expense-row';
        else if(debt>0)row.className='daily-debtor-row';
        const customer=document.createElement('td');customer.className='daily-table-customer';customer.textContent=sale.customer||'—';
        const product=document.createElement('td');product.className='daily-table-product';product.textContent=isExpense?'Gasto':(sale.product||'Venta');
        const price=document.createElement('td');price.className='daily-table-price'+(isExpense?' daily-expense-price':'');price.textContent=(isExpense?'−':'')+money(!isExpense&&debt>0?paid:saleTotal);
        const actionsCell=document.createElement('td');actionsCell.className='daily-row-actions';
        const actionWrap=document.createElement('div');actionWrap.className='movement-actions';
        const menuButton=document.createElement('button');menuButton.type='button';menuButton.className='movement-menu-toggle';menuButton.textContent='⋮';menuButton.setAttribute('aria-label','Opciones del movimiento');menuButton.setAttribute('aria-expanded','false');
        const actionMenu=document.createElement('div');actionMenu.className='movement-action-menu';actionMenu.hidden=true;
        const addAction=(label,className,handler)=>{
          const button=document.createElement('button');button.type='button';button.className=className||'';button.textContent=label;
          button.addEventListener('click',()=>{actionMenu.hidden=true;actionMenu.remove();menuButton.setAttribute('aria-expanded','false');handler();});
          actionMenu.append(button);
        };
        if(!isExpense){
          addAction('Comprobante','receipt-button',()=>downloadReceipt(sale));
          if(debt>0)addAction('Registrar pago','payment-button',()=>registerPayment(sale));
        }
        addAction('Editar','',()=>openEditMovement(sale));
        addAction('Borrar','delete-movement',()=>{
          if(!confirm('¿Eliminar este movimiento? Esta acción no se puede deshacer.'))return;
          state.entries=state.entries.filter(entry=>entry.id!==sale.id);saveState();render();renderDailySales();showToast('Movimiento eliminado.');
        });
        menuButton.addEventListener('click',()=>{
          const shouldOpen=actionMenu.hidden;
          document.querySelectorAll('.movement-action-menu').forEach(menu=>{menu.hidden=true;menu.remove();});
          document.querySelectorAll('.movement-menu-toggle').forEach(button=>button.setAttribute('aria-expanded','false'));
          if(shouldOpen){
            const rect=menuButton.getBoundingClientRect();
            actionMenu.hidden=false;
            actionMenu.style.cssText='position:fixed!important;display:block!important;visibility:visible!important;z-index:2147483647!important;min-width:154px;background:#fff;border:1px solid #e5ddf3;border-radius:10px;padding:5px;box-shadow:0 10px 28px #30204420;text-align:left;';
            document.body.appendChild(actionMenu);
            const menuRect=actionMenu.getBoundingClientRect();
            const top=Math.max(8,Math.min(rect.bottom+5,window.innerHeight-menuRect.height-8));
            const left=Math.max(8,Math.min(rect.right-menuRect.width,window.innerWidth-menuRect.width-8));
            actionMenu.style.top=top+'px';
            actionMenu.style.left=left+'px';
            menuButton.setAttribute('aria-expanded','true');
          }else{
            actionMenu.hidden=true;
            actionMenu.remove();
            menuButton.setAttribute('aria-expanded','false');
          }
        });
        actionWrap.append(menuButton,actionMenu);actionsCell.append(actionWrap);
        row.append(customer,product,price,actionsCell);tbody.append(row);
      });
    }
    table.append(tbody);tableWrap.append(table);list.append(tableWrap);
    const incomeTotal=daySales.filter(item=>item.type!=='expense').reduce((sum,item)=>sum+Number(item.paidAmount??item.totalAmount??item.amount),0);
    const expenseTotal=daySales.filter(item=>item.type==='expense').reduce((sum,item)=>sum+Number(item.amount),0);
    const footer=document.createElement('div');footer.className='daily-sales-footer';
    const label=document.createElement('strong');label.textContent='TOTAL';
    const amount=document.createElement('strong');amount.textContent=(incomeTotal-expenseTotal<0?'−':'')+money(Math.abs(incomeTotal-expenseTotal));
    footer.append(label,amount);list.append(footer);
    const active=tabs.querySelector('.daily-date-tab.active');
    active?.scrollIntoView({block:'nearest',inline:'center'});
  }
  function renderDebtors(){
    const list=$('debtorsList');if(!list)return;
    const tabs=$('debtorsDateTabs');
    if(tabs){
      tabs.replaceChildren();
      const year=new Date().getFullYear();
      const dates=[];
      for(let month=0;month<12;month++){
        const days=new Date(year,month+1,0).getDate();
        for(let day=1;day<=days;day++)dates.push(year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'));
      }
      if(!dates.includes(selectedDebtorsDate))selectedDebtorsDate=dates[0];
      dates.forEach(date=>{
        const parsed=new Date(date+'T12:00:00');
        const button=document.createElement('button');
        button.type='button';button.className='daily-date-tab'+(date===selectedDebtorsDate?' active':'');
        button.textContent=new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short'}).format(parsed);
        button.setAttribute('aria-pressed',String(date===selectedDebtorsDate));
        button.addEventListener('click',()=>{selectedDebtorsDate=date;renderDebtors();});
        tabs.append(button);
      });
    }
    list.replaceChildren();
    const debtors=state.entries.filter(entry=>entry.type==='income'&&entry.date===selectedDebtorsDate&&Number(entry.totalAmount??entry.amount)>Number(entry.paidAmount??entry.totalAmount??entry.amount));
    if(!debtors.length){const empty=document.createElement('p');empty.className='debtors-empty';empty.textContent='No hay saldos pendientes para este día.';list.append(empty);}
    else {
      debtors.sort((a,b)=>a.date.localeCompare(b.date));
      const wrap=document.createElement('div');wrap.className='debtors-table-wrap';
      const table=document.createElement('table');table.className='debtors-table';
      const thead=document.createElement('thead');const head=document.createElement('tr');
      ['Cliente','Producto','Total','Pagado','Pendiente','Acciones'].forEach(label=>{const th=document.createElement('th');th.textContent=label;head.append(th);});
      thead.append(head);table.append(thead);
      const tbody=document.createElement('tbody');
      debtors.forEach(entry=>{
        const row=document.createElement('tr');
        const saleTotal=Number(entry.totalAmount??entry.amount),paid=Number(entry.paidAmount??saleTotal),balance=Math.max(0,saleTotal-paid);
        const customer=document.createElement('td');customer.textContent=entry.customer||'Cliente sin nombre';
        const product=document.createElement('td');product.textContent=(entry.product||'Venta')+(Number(entry.quantity||1)>1?' × '+Number(entry.quantity):'');
        const total=document.createElement('td');total.textContent=money(saleTotal);
        const paidCell=document.createElement('td');paidCell.textContent=money(paid);
        const debt=document.createElement('td');debt.className='debtor-table-balance';debt.textContent=money(balance);
        const actions=document.createElement('td');actions.className='debtor-table-actions';
        const actionWrap=document.createElement('div');actionWrap.className='movement-actions';
        const menuButton=document.createElement('button');menuButton.type='button';menuButton.className='movement-menu-toggle';menuButton.textContent='⋮';menuButton.setAttribute('aria-label','Opciones del movimiento');menuButton.setAttribute('aria-expanded','false');
        const actionMenu=document.createElement('div');actionMenu.className='movement-action-menu';actionMenu.hidden=true;
        const addAction=(label,className,handler)=>{
          const button=document.createElement('button');button.type='button';button.className=className||'';button.textContent=label;
          button.addEventListener('click',()=>{actionMenu.hidden=true;actionMenu.remove();menuButton.setAttribute('aria-expanded','false');handler();});
          actionMenu.append(button);
        };
        addAction('Comprobante','receipt-button',()=>downloadReceipt(entry));
        addAction('Registrar pago','payment-button',()=>registerPayment(entry));
        addAction('Editar','',()=>openEditMovement(entry));
        addAction('Borrar','delete-movement',()=>{
          if(!confirm('¿Eliminar esta venta? Esta acción no se puede deshacer.'))return;
          state.entries=state.entries.filter(item=>item.id!==entry.id);saveState();render();renderDailySales();renderDebtors();showToast('Venta eliminada.');
        });
        menuButton.addEventListener('click',()=>{
          const shouldOpen=actionMenu.hidden;
          document.querySelectorAll('.movement-action-menu').forEach(menu=>{menu.hidden=true;menu.remove();});
          document.querySelectorAll('.movement-menu-toggle').forEach(button=>button.setAttribute('aria-expanded','false'));
          if(shouldOpen){
            const rect=menuButton.getBoundingClientRect();
            actionMenu.hidden=false;
            actionMenu.style.cssText='position:fixed!important;display:block!important;visibility:visible!important;z-index:2147483647!important;min-width:154px;background:#fff;border:1px solid #e5ddf3;border-radius:10px;padding:5px;box-shadow:0 10px 28px #30204420;text-align:left;';
            document.body.appendChild(actionMenu);
            const menuRect=actionMenu.getBoundingClientRect();
            actionMenu.style.top=Math.max(8,Math.min(rect.bottom+5,window.innerHeight-menuRect.height-8))+'px';
            actionMenu.style.left=Math.max(8,Math.min(rect.right-menuRect.width,window.innerWidth-menuRect.width-8))+'px';
            menuButton.setAttribute('aria-expanded','true');
          }else{actionMenu.hidden=true;actionMenu.remove();menuButton.setAttribute('aria-expanded','false');}
        });
        actionWrap.append(menuButton,actionMenu);actions.append(actionWrap);
        row.append(customer,product,total,paidCell,debt,actions);tbody.append(row);
      });
      table.append(tbody);wrap.append(table);list.append(wrap);
    }
    const active=tabs?.querySelector('.daily-date-tab.active');
    active?.scrollIntoView({block:'nearest',inline:'center'});
  }
  function downloadReceipt(entry){
    const saleTotal=Number(entry.totalAmount??entry.amount),paid=Number(entry.paidAmount??saleTotal),debt=Math.max(0,saleTotal-paid);
    const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Comprobante de venta</title><style>body{font-family:Arial,sans-serif;color:#302a40;margin:36px}main{max-width:620px;margin:auto;border:1px solid #e8e1f4;border-radius:16px;padding:28px}h1{font-size:22px;margin:0 0 6px}small{color:#777}table{width:100%;border-collapse:collapse;margin:24px 0}td{padding:11px 0;border-bottom:1px solid #eee}td:last-child{text-align:right;font-weight:bold}.total{font-size:19px;color:#8056d9}.foot{margin-top:24px;padding:14px;background:#f5f0ff;border-radius:9px}@media print{body{margin:0}main{border:0}}</style></head><body><main><h1>AD INTEGRUM</h1><small>Comprobante de venta · No válido como factura fiscal</small><table><tr><td>Fecha</td><td>'+escapeHtml(entry.date||'')+'</td></tr><tr><td>Cliente</td><td>'+escapeHtml(entry.customer||'No especificado')+'</td></tr><tr><td>Producto</td><td>'+escapeHtml(entry.product||'Venta')+' × '+Number(entry.quantity||1)+'</td></tr><tr><td>Total</td><td>'+money(entry.amount)+'</td></tr><tr><td>Pagado acumulado</td><td>'+money(paid)+'</td></tr>'+(entry.paymentAmount!==undefined?'<tr><td>Pago recibido ahora</td><td>'+money(entry.paymentAmount)+'</td></tr>':'')+'<tr><td>Saldo pendiente</td><td>'+money(debt)+'</td></tr></table><div class="foot">'+(debt>0?'Este comprobante registra un pago parcial. Saldo pendiente: '+money(debt):'Pago completo. ¡Gracias por tu compra!')+'</div></main><script>window.onload=()=>window.print()<\/script></body></html>';
    const blob=new Blob([html],{type:'text/html;charset=utf-8'});const url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download='comprobante-'+(entry.date||'venta')+'.html';document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
    const printWindow=window.open('','_blank');if(printWindow){printWindow.document.open();printWindow.document.write(html);printWindow.document.close();}
    showToast('Comprobante descargado. Podés guardarlo también como PDF al imprimir.');
  }
  let paymentEntry=null;
  function registerPayment(entry){
    paymentEntry=entry;
    const saleTotal=Number(entry.totalAmount??entry.amount);
    const balance=Math.max(0,saleTotal-Number(entry.paidAmount??saleTotal));
    $('paymentPendingAmount').textContent=money(balance);
    $('paymentCustomer').textContent=entry.customer||'Cliente sin nombre';
    $('paymentAmount').value='';
    $('paymentFeedback').textContent='';
    $('paymentModal').hidden=false;
    $('paymentAmount').focus();
  }
  function closePaymentModal(){
    $('paymentModal').hidden=true;
    $('paymentForm').reset();
    $('paymentFeedback').textContent='';
    paymentEntry=null;
  }
  function setChartTab(tab){
    const balance=tab==='balance';
    $('monthlyChart').closest('.chart-panel').hidden=!balance;
    $('incomeExpensePanel').hidden=balance;
    $('chartTabBalance').classList.toggle('active',balance);
    $('chartTabIncomeExpense').classList.toggle('active',!balance);
    $('chartTabBalance').setAttribute('aria-pressed',String(balance));
    $('chartTabIncomeExpense').setAttribute('aria-pressed',String(!balance));
  }
  function renderChart(){
    const mode=$('chartPeriod').value;
    const year=Number($('chartYear').value)||new Date().getFullYear();
    const month=Number($('chartMonth').value);
    $('chartMonthField').hidden=mode!=='day';
    $('chartYearField').hidden=mode==='year';
    let points=[];
    if(mode==='day'){
      const days=new Date(year,month+1,0).getDate();
      points=Array.from({length:days},(_,day)=>({label:String(day+1),key:year+'-'+String(month+1).padStart(2,'0')+'-'+String(day+1).padStart(2,'0'),income:0,expense:0}));
    }else if(mode==='month'){
      const names=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
      points=names.map((name,index)=>({label:name,key:year+'-'+String(index+1).padStart(2,'0'),income:0,expense:0}));
    }else{
      const years=[...new Set(state.entries.map(entry=>Number(String(entry.date||'').slice(0,4))).filter(value=>Number.isFinite(value)&&value>1900))];
      const current=new Date().getFullYear();
      const first=Math.min(current,...years);
      const last=Math.max(current,...years);
      points=Array.from({length:last-first+1},(_,index)=>{const value=first+index;return{label:String(value),key:String(value),income:0,expense:0};});
    }
    state.entries.forEach(entry=>{
      if(!entry.date)return;
      const entryYear=Number(entry.date.slice(0,4)),entryMonth=Number(entry.date.slice(5,7))-1;
      let point;
      if(mode==='day'){
        if(entryYear!==year||entryMonth!==month)return;
        point=points[Number(entry.date.slice(8,10))-1];
      }else if(mode==='month'){
        if(entryYear!==year)return;
        point=points[entryMonth];
      }else point=points.find(item=>item.key===String(entryYear));
      if(!point)return;
      if(entry.type==='expense')point.expense+=Number(entry.amount)||0;
      else point.income+=Number(entry.amount)||0;
    });
    const totalIncome=points.reduce((sum,item)=>sum+item.income,0);
    const totalExpense=points.reduce((sum,item)=>sum+item.expense,0);
    $('chartIncomeTotal').textContent=money(totalIncome);
    $('chartExpenseTotal').textContent=money(totalExpense);
    const net=totalIncome-totalExpense;
    $('chartBalanceTotal').textContent=(net<0?'−':'')+money(Math.abs(net));
    $('chartBalanceTotal').classList.toggle('negative',net<0);
    $('chartIncomeLabel').textContent=mode==='day'?'Ingresos del mes':mode==='month'?'Ingresos del año':'Ingresos del período';
    $('chartExpenseLabel').textContent=mode==='day'?'Gastos del mes':mode==='month'?'Gastos del año':'Gastos del período';
    $('chartBalanceLabel').textContent=mode==='day'?'Balance del mes':mode==='month'?'Balance del año':'Balance del período';
    const svg=$('monthlyChart');svg.replaceChildren();
    const ns='http://www.w3.org/2000/svg',width=900,height=360,left=68,right=18,top=24,bottom=58;
    const plotWidth=width-left-right,plotHeight=height-top-bottom;
    const values=points.map(item=>item.income-item.expense);
    const low=Math.min(0,...values),high=Math.max(0,...values);
    const span=Math.max(1,high-low);
    const padding=span*.12;
    const min=low-padding,max=high+padding;
    const y=value=>top+(max-value)/(max-min)*plotHeight;
    const x=index=>left+(points.length===1?plotWidth/2:plotWidth*index/(points.length-1));
    const make=(tag,attrs)=>{const node=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,String(value)));svg.append(node);return node;};
    const label=(xPos,yPos,value,attrs={})=>{const node=make('text',{x:xPos,y:yPos,...attrs});node.textContent=value;return node;};
    for(let i=0;i<=4;i++){
      const value=max-(max-min)*i/4,position=y(value);
      make('line',{x1:left,y1:position,x2:width-right,y2:position,stroke:value===0?'#aab4bf':'#e8edf0','stroke-width':value===0?1.5:1});
      label(left-10,position+4,money(value),{fill:'#8794a2','font-size':11,'text-anchor':'end'});
    }
    const path=points.map((item,index)=>(index?'L':'M')+' '+x(index)+' '+y(values[index])).join(' ');
    if(points.length>1)make('path',{d:path,fill:'none',stroke:'#8b65c7','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'});
    points.forEach((item,index)=>{
      const value=values[index],cx=x(index),cy=y(value);
      make('circle',{cx,cy,r:mode==='day'?3.5:5,fill:'#8b65c7',stroke:'#fff','stroke-width':2});
      const showLabel=mode!=='day'||points.length<=16||index%2===0||index===points.length-1;
      if(showLabel)label(cx,top+plotHeight+27,item.label,{fill:'#687888','font-size':mode==='year'?10:11,'text-anchor':'middle'});
    });
    const bars=$('incomeExpenseChart');bars.replaceChildren();
    const barMax=Math.max(1,...points.flatMap(item=>[item.income,item.expense]));
    const barMagnitude=Math.pow(10,Math.floor(Math.log10(barMax)));
    const barTop=Math.ceil(barMax/(barMagnitude/2))*(barMagnitude/2)||1;
    const barY=value=>top+plotHeight-(value/barTop)*plotHeight;
    const makeBar=(tag,attrs,value)=>{const node=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([key,attr])=>node.setAttribute(key,String(attr)));if(value!==undefined)node.textContent=value;bars.append(node);return node;};
    for(let i=0;i<=4;i++){
      const value=barTop*i/4,position=barY(value);
      makeBar('line',{x1:left,y1:position,x2:width-right,y2:position,stroke:'#e8edf0','stroke-width':1});
      makeBar('text',{x:left-10,y:position+4,fill:'#8794a2','font-size':11,'text-anchor':'end'},money(value));
    }
    const barGroupWidth=plotWidth/points.length;
    const barWidth=Math.max(2,Math.min(mode==='day'?9:18,barGroupWidth*.28));
    points.forEach((item,index)=>{
      const center=left+barGroupWidth*(index+.5);
      const incomeHeight=item.income/barTop*plotHeight,expenseHeight=item.expense/barTop*plotHeight;
      makeBar('rect',{x:center-barWidth-1,y:barY(item.income),width:barWidth,height:Math.max(item.income?2:0,incomeHeight),rx:3,fill:'#20a783'});
      makeBar('rect',{x:center+1,y:barY(item.expense),width:barWidth,height:Math.max(item.expense?2:0,expenseHeight),rx:3,fill:'#e05252'});
      const showLabel=mode!=='day'||points.length<=16||index%2===0||index===points.length-1;
      if(showLabel)makeBar('text',{x:center,y:top+plotHeight+27,fill:'#687888','font-size':mode==='year'?10:11,'text-anchor':'middle'},item.label);
    });
    $('chartEmpty').hidden=points.some(item=>item.income||item.expense);
    $('chartEmpty').textContent='No hay movimientos registrados para este período.';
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
    editingEntryId=null;
    const income=type==='income';
    $('modalEyebrow').textContent=income?'REGISTRAR INGRESO':'REGISTRAR GASTO';
    $('modalTitle').textContent=income?'Registrar venta':'Agregar gasto';
    $('saveMovement').textContent=income?'Guardar ingreso':'Guardar gasto';
    $('productField').hidden=!income;
    $('paidAmountField').hidden=!income;
    $('amountLabel').textContent=income?'Total de la venta':'Importe';
    $('saleCustomerLabel').textContent=income?'Cliente':'Motivo';
    $('saleCustomer').placeholder=income?'Nombre del cliente':'Ej. Combustible, alquiler, mercadería';
    $('saleQuantity').value='1';
    $('saleCustomer').value='';
    $('paidAmount').value='';
    $('debtPreview').textContent='Si el pago es menor al total, la diferencia quedará pendiente.';
    fillProductOptions();
    $('entryDate').value=localDate();
    $('amount').value='';
    $('amount').readOnly=false;
    $('formFeedback').textContent='';
    $('movementModal').hidden=false;
    if(!income)$('amount').focus();
    $('dropdownMenu').classList.remove('open');
    $('menuToggle').setAttribute('aria-expanded','false');
  }
  function escapeHtml(value){return String(value).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));}
  function openEditMovement(entry){
    currentType=entry.type;
    editingEntryId=entry.id;
    const income=entry.type==='income';
    $('modalEyebrow').textContent='EDITAR MOVIMIENTO';
    $('modalTitle').textContent=income?'Editar venta':'Editar gasto';
    $('saveMovement').textContent='Guardar cambios';
    $('productField').hidden=!income;
    $('paidAmountField').hidden=!income;
    $('amountLabel').textContent=income?'Total de la venta':'Importe';
    $('saleCustomerLabel').textContent=income?'Cliente':'Motivo';
    $('saleCustomer').placeholder=income?'Nombre del cliente':'Ej. Combustible, alquiler, mercadería';
    $('saleQuantity').value=String(entry.quantity||1);
    $('saleCustomer').value=entry.customer||'';
    $('paidAmount').value=income?String(entry.paidAmount??entry.amount):'';
    $('debtPreview').textContent=income?'Saldo pendiente: '+money(Math.max(0,Number(entry.totalAmount??entry.amount)-Number(entry.paidAmount??entry.totalAmount??entry.amount))):'';
    fillProductOptions();
    $('saleProduct').value=income?(state.products.find(p=>p.name===entry.product)?.id||''):'';
    $('entryDate').value=entry.date||localDate();
    $('amount').value=String(entry.totalAmount??entry.amount);
    $('amount').readOnly=false;
    if(income){
      const product=state.products.find(p=>p.id===$('saleProduct').value);
      $('salePriceHint').textContent=product?money(product.price)+' por unidad · Total: '+money(product.price*(Number(entry.quantity)||1)):'El producto original ya no está en la lista. Elegí uno para actualizar el precio.';
    }
    $('formFeedback').textContent='';
    $('movementModal').hidden=false;
    $('dropdownMenu').classList.remove('open');
    $('menuToggle').setAttribute('aria-expanded','false');
  }
  function closeForm(){
    $('movementModal').hidden=true;
    $('movementForm').reset();
  }

  function navigate(route){
    const target=route==='sales'?'#ventas':route==='products'?'#productos':route==='chart'?'#grafico':route==='debtors'?'#deudores':route==='clinical'?'#historias-clinicas':'#inicio';
    if(location.hash===target)showRoute(route);else location.hash=target;
  }
  function showRoute(route){
    window.scrollTo({top:0,left:0,behavior:'instant'});
    const sales=route==='sales';
    const products=route==='products';
    const chart=route==='chart';
    const debtors=route==='debtors';
    const clinical=route==='clinical';
    $('dashboardPage').hidden=sales||products||chart||debtors||clinical;
    $('dailySalesPage').hidden=!sales;
    $('productsPage').hidden=!products;
    $('chartPage').hidden=!chart;
    $('debtorsPage').hidden=!debtors;
    $('clinicalHistoriesPage').hidden=!clinical;
    $('navHome').classList.toggle('active',!sales&&!products&&!chart&&!debtors&&!clinical);
    $('navDailySales').classList.toggle('active',sales);
    $('navProducts').classList.toggle('active',products);
    $('navChart').classList.toggle('active',chart);
    if(sales)renderDailySales();
    if(products)renderCatalog();
    if(chart)renderChart();
    if(debtors)renderDebtors();
    if(clinical)renderClinicalHistories();
  }
  $('goToday').addEventListener('click',()=>{selectedSalesDate=localDate();renderDailySales();});
  $('debtorsGoToday').addEventListener('click',()=>{selectedDebtorsDate=localDate();renderDebtors();});
  $('addClinicalHistory').addEventListener('click',openClinicalHistoryModal);
  $('closeCompleteClinicalHistory').addEventListener('click',closeCompleteClinicalHistory);
  $('completeClinicalHistoryModal').addEventListener('click',event=>{if(event.target===$('completeClinicalHistoryModal'))closeCompleteClinicalHistory();});
  $('saveClinicalBackground').addEventListener('click',saveClinicalBackground);
  $('addClinicalRecord').addEventListener('click',addClinicalRecord);
  $('clinicalPatientSearch').addEventListener('input',renderClinicalHistories);
  $('addClinicalTestHistories').addEventListener('click',addClinicalTestHistories);
  $('closeClinicalHistoryModal').addEventListener('click',closeClinicalHistoryModal);
  $('clinicalHistoryModal').addEventListener('click',event=>{if(event.target===$('clinicalHistoryModal'))closeClinicalHistoryModal();});
  $('clinicalBirthDate').addEventListener('input',calculateClinicalAge);
  $('clinicalStepBack').addEventListener('click',()=>{if(clinicalStep>0){clinicalStep--;renderClinicalStep();}});
  $('clinicalStepNext').addEventListener('click',()=>{
    const fields=[...document.querySelector('.clinical-form-step[data-step="'+clinicalStep+'"]').querySelectorAll('input,select')];
    const invalid=fields.find(field=>field.required&&!field.checkValidity());
    if(invalid){invalid.reportValidity();return;}
    if(clinicalStep<3){clinicalStep++;renderClinicalStep();}
  });
  $('clinicalHistoryForm').addEventListener('submit',event=>{
    event.preventDefault();
    const requiredFields=[...$('clinicalHistoryForm').querySelectorAll('[required]')];
    const invalid=requiredFields.find(field=>!field.value.trim()||!field.checkValidity());
    if(invalid){
      const step=invalid.closest('.clinical-form-step');
      if(step){clinicalStep=Number(step.dataset.step);renderClinicalStep();}
      invalid.reportValidity();
      return;
    }
    calculateClinicalAge();
    const patient={id:editingClinicalHistoryId|| (window.crypto?.randomUUID?crypto.randomUUID():String(Date.now())+Math.random()),fullName:$('clinicalFullName').value.trim(),dni:$('clinicalDni').value.trim(),email:$('clinicalEmail').value.trim(),birthDate:$('clinicalBirthDate').value,age:$('clinicalAge').value,gender:$('clinicalGender').value,address:$('clinicalAddress').value.trim(),city:$('clinicalCity').value.trim(),phone:$('clinicalPhone').value.trim(),coverage:$('clinicalCoverage').value.trim(),plan:$('clinicalPlan').value.trim(),memberNumber:$('clinicalMemberNumber').value.trim(),createdAt:new Date().toISOString()};
    try{
      const previous=state.clinicalHistories.slice();
      state.clinicalHistories=Array.isArray(state.clinicalHistories)?state.clinicalHistories:[];
      if(editingClinicalHistoryId){
        const index=state.clinicalHistories.findIndex(item=>item.id===editingClinicalHistoryId);
        if(index<0)throw new Error('No se encontró la historia clínica.');
        patient.isDemo=state.clinicalHistories[index].isDemo||false;
        state.clinicalHistories[index]={...state.clinicalHistories[index],...patient};
      }else state.clinicalHistories.push(patient);
      try{saveState();}catch(error){state.clinicalHistories=previous;throw error;}
      const wasEditing=Boolean(editingClinicalHistoryId);
      closeClinicalHistoryModal();
      renderClinicalHistories();
      showToast(wasEditing?'Historia clínica actualizada.':'Historia clínica guardada correctamente.');
    }catch(error){
      $('clinicalHistoryFeedback').textContent='No se pudo guardar. Revisá el espacio disponible del navegador e intentá nuevamente.';
    }
  });
  $('openClinicalHistories').addEventListener('click',()=>{
    $('dropdownMenu').classList.remove('open');
    $('menuToggle').setAttribute('aria-expanded','false');
    navigate('clinical');
  });
  $('navHome').addEventListener('click',()=>navigate('home'));
  $('navDailySales').addEventListener('click',()=>navigate('sales'));
  window.addEventListener('hashchange',()=>showRoute(location.hash==='#ventas'?'sales':location.hash==='#productos'?'products':location.hash==='#grafico'?'chart':location.hash==='#deudores'?'debtors':location.hash==='#historias-clinicas'?'clinical':'home'));
  $('navProducts').addEventListener('click',()=>navigate('products'));
  $('navChart').addEventListener('click',()=>navigate('chart'));
  const chartYears=$('chartYear');
  const years=[...new Set([new Date().getFullYear(),...state.entries.map(entry=>Number(String(entry.date||'').slice(0,4))).filter(year=>Number.isFinite(year)&&year>1900)])].sort((x,y)=>y-x);
  years.forEach(year=>chartYears.add(new Option(String(year),String(year))));
  chartYears.value=String(new Date().getFullYear());
  $('chartMonth').value=String(new Date().getMonth());
  $('chartTabBalance').addEventListener('click',()=>setChartTab('balance'));
  $('chartTabIncomeExpense').addEventListener('click',()=>setChartTab('incomeExpense'));
  $('chartPeriod').addEventListener('change',renderChart);
  $('chartYear').addEventListener('change',renderChart);
  $('chartMonth').addEventListener('change',renderChart);
  $('openDebtors').addEventListener('click',()=>{navigate('debtors');$('dropdownMenu').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');});
  $('productForm').addEventListener('submit',event=>{event.preventDefault();const name=$('newProductName').value.trim();const price=Number($('newProductPrice').value);if(!name||!Number.isFinite(price)||price<=0)return;state.products.push({id:window.crypto?.randomUUID?crypto.randomUUID():String(Date.now())+Math.random(),name,price:Math.round(price*100)/100});saveState();$('productForm').reset();renderCatalog();fillProductOptions();showToast('Producto agregado a la lista.');});
  $('productEditForm').addEventListener('submit',event=>{
    event.preventDefault();
    const product=state.products.find(item=>item.id===editingProductId);
    const name=$('editProductName').value.trim();
    const price=Number($('editProductPrice').value);
    if(!product){$('productFormFeedback').textContent='No se encontró el producto.';return;}
    if(!name){$('productFormFeedback').textContent='Ingresá un nombre.';return;}
    if(!Number.isFinite(price)||price<=0){$('productFormFeedback').textContent='Ingresá un precio válido.';return;}
    product.name=name;product.price=Math.round(price*100)/100;
    saveState();closeProductModal();renderCatalog();fillProductOptions();
    showToast('Producto actualizado correctamente.');
  });
  $('closePaymentModal').addEventListener('click',closePaymentModal);
  $('paymentModal').addEventListener('click',event=>{if(event.target===$('paymentModal'))closePaymentModal();});
  $('paymentForm').addEventListener('submit',event=>{
    event.preventDefault();
    if(!paymentEntry)return;
    const saleTotal=Number(paymentEntry.totalAmount??paymentEntry.amount);
    const balance=Math.max(0,saleTotal-Number(paymentEntry.paidAmount??saleTotal));
    const payment=Number($('paymentAmount').value);
    if(!Number.isFinite(payment)||payment<=0||payment>balance){
      $('paymentFeedback').textContent='Ingresá un monto mayor a cero y no superior al saldo pendiente.';
      return;
    }
    paymentEntry.paidAmount=Math.round((Number(paymentEntry.paidAmount??paymentEntry.amount)+payment)*100)/100;
    paymentEntry.lastPaymentDate=localDate();
    const receiptEntry={...paymentEntry,paidAmount:paymentEntry.paidAmount,paymentAmount:payment};
    saveState();closePaymentModal();renderDailySales();render();renderDebtors();
    downloadReceipt(receiptEntry);
  });
  $('closeProductEditModal').addEventListener('click',closeProductModal);
  $('productEditModal').addEventListener('click',event=>{if(event.target===$('productEditModal'))closeProductModal();});
  $('saleProduct').addEventListener('change',updateSaleAmount);
  $('saleQuantity').addEventListener('input',updateSaleAmount);
  $('amount').addEventListener('input',()=>{
    const total=Number($('amount').value)||0;
    if(!$('paidAmount').value)$('paidAmount').value=String(total);
    $('debtPreview').textContent='Saldo pendiente: '+money(Math.max(0,total-(Number($('paidAmount').value)||0)));
  });
  $('paidAmount').addEventListener('input',()=>{
    const total=Number($('amount').value)||0,paid=Number($('paidAmount').value)||0;
    $('debtPreview').textContent='Saldo pendiente: '+money(Math.max(0,total-paid));
  });
  $('menuToggle').addEventListener('click',()=>{
    const open=$('dropdownMenu').classList.toggle('open');
    $('menuToggle').setAttribute('aria-expanded',String(open));
  });
  $('dropdownMenu').addEventListener('click',event=>{
    const button=event.target.closest('[data-open-form]');
    if(button)openForm(button.dataset.openForm);
  });
  $('registerSale').addEventListener('click',()=>openForm('income'));
  $('registerExpense').addEventListener('click',()=>openForm('expense'));
  $('closeModal').addEventListener('click',closeForm);
  $('movementModal').addEventListener('click',event=>{if(event.target===$('movementModal'))closeForm();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeForm();closePaymentModal();closeClinicalHistoryModal();$('dropdownMenu').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');}});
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
    const product=currentType==='income'?state.products.find(p=>p.id===$('saleProduct').value):null;
    if(currentType==='income'&&!product){$('formFeedback').textContent='Primero seleccioná un producto de la lista.';return;}
    const paidAmount=currentType==='income'?Number($('paidAmount').value||0):amount;
    if(currentType==='income'&&(!Number.isFinite(paidAmount)||paidAmount<0||paidAmount>amount)){$('formFeedback').textContent='El monto pagado debe estar entre cero y el total de la venta.';return;}
    const movement={type:currentType,amount:Math.round(amount*100)/100,totalAmount:Math.round(amount*100)/100,paidAmount:Math.round(paidAmount*100)/100,customer:$('saleCustomer').value.trim(),product:product?.name||'',quantity:currentType==='income'?Math.max(1,Number($('saleQuantity').value)||1):1,date};
    if(editingEntryId){
      const existing=state.entries.find(entry=>entry.id===editingEntryId);
      if(!existing){$('formFeedback').textContent='No se encontró el movimiento para editar.';return;}
      Object.assign(existing,movement);
      selectedSalesDate=date;
      saveState();closeForm();render();renderDailySales();renderDebtors();
      showToast('Cambios guardados correctamente.');
    }else{
      const id=window.crypto?.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
      state.entries.push({id,...movement,createdAt:new Date().toISOString()});
      saveState();closeForm();render();
      showToast((currentType==='income'?'Ingreso':'Gasto')+' registrado correctamente.');
    }
  });
  const loginScreen=$('loginScreen');
  const appShell=document.querySelector('.app-shell');
  function applyAuthSession(session){
    const user=session?.user;
    loginScreen.hidden=!!user;
    appShell.hidden=!user;
    if(user){
      currentProfessional=user.user_metadata?.full_name||user.user_metadata?.name||user.email?.split('@')[0]||'Profesional';
    }else{
      currentProfessional='';
    }
  }
  if(!supabaseClient){
    $('loginError').textContent='No se pudo iniciar el módulo de acceso. Recargá la página.';
  }else{
    supabaseClient.auth.onAuthStateChange((_event,session)=>applyAuthSession(session));
    supabaseClient.auth.getSession().then(({data,error})=>{
      if(error){$('loginError').textContent='No se pudo verificar la sesión. Volvé a ingresar.';return;}
      applyAuthSession(data.session);
    });
  }
  $('loginForm').addEventListener('submit',async event=>{
    event.preventDefault();
    if(!supabaseClient){$('loginError').textContent='No se pudo conectar con el servicio de acceso.';return;}
    const email=$('loginUsername').value.trim();
    const password=$('loginPassword').value;
    const submit=$('loginForm').querySelector('button[type="submit"]');
    submit.disabled=true;
    submit.textContent='Ingresando…';
    $('loginError').textContent='';
    const {error}=await supabaseClient.auth.signInWithPassword({email,password});
    submit.disabled=false;
    submit.textContent='Ingresar';
    if(error){
      $('loginError').textContent='No se pudo iniciar sesión. Revisá el correo y la contraseña.';
      $('loginPassword').value='';
      $('loginPassword').focus();
    }
  });
  $('signOutButton').addEventListener('click',async()=>{
    if(!supabaseClient)return;
    const {error}=await supabaseClient.auth.signOut();
    if(error)showToast('No se pudo cerrar la sesión. Intentá nuevamente.');
  });
  render();
  showRoute(location.hash==='#ventas'?'sales':location.hash==='#productos'?'products':location.hash==='#grafico'?'chart':location.hash==='#deudores'?'debtors':location.hash==='#historias-clinicas'?'clinical':'home');
})();