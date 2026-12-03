(function () {
  const { icon, esc, openModal, toast, confirm } = UI;

  function render(root) {
    const gestor = Nuvem.perfil?.admin || Nuvem.perfil?.empresaIds?.length;
    const obras = gestor ? App.obras : App.obras.filter(Nuvem.podeGerenciarAcessos);
    const bloqueada = (o) => o.excluindo || App.empresas.some((e) => e.id === o.empresaId && e.excluindo);
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const filtro = params.get('empresa');
    const empresaFiltro = App.empresas.some((e) => e.id === filtro) ? filtro : '';
    const lista = empresaFiltro ? obras.filter((o) => o.empresaId === empresaFiltro) : obras;
    root.innerHTML = `
      <div class="toolbar filter-toolbar">
        <label class="search">${icon('search')}<input class="input" type="search" placeholder="Buscar obra…" aria-label="Buscar obra" data-busca-cards></label>
        ${App.empresas.length > 1 ? `<select class="select toolbar-filter" aria-label="Filtrar por empresa" data-empresa><option value="">Empresas</option>${App.empresas.map((e) => `<option value="${esc(e.id)}" ${empresaFiltro === e.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select>` : ''}
        ${gestor ? `<div class="toolbar-actions">
          ${Nuvem.perfil.admin && App.empresas.some((e) => !e.excluindo) && !obras.some((o) => o.id === 'teste') ? '<button class="btn btn-outline" data-teste>Criar obra com dados fictícios</button>' : ''}
          <button class="btn btn-primary" data-add ${App.empresas.some((e) => !e.excluindo) ? '' : 'disabled'}>${icon('plus', 'i-sm')}Adicionar obra</button>
        </div>` : ''}
      </div>
      ${Nuvem.perfil.admin && !App.empresas.length ? '<a class="btn btn-outline" href="#/empresas">Cadastre uma empresa primeiro</a>' : ''}
      <p class="muted mt-0">Cada obra pertence a uma empresa e mantém seu estoque, equipe, locais e histórico separados.</p>
      <div class="grid grid-3">${lista.map((o) => `
        <section class="card obra-card" data-texto-busca="${esc([o.nome, o.endereco, o.responsavel].filter(Boolean).join(' '))}">
          <div class="obra-card__heading">${icon('building')}<h3>${esc(o.nome)}</h3></div>
          <p class="muted">${esc(App.empresas.find((e) => e.id === o.empresaId)?.nome || o.empresaNome || 'Obra compartilhada')}</p>
          <div>${o.id === Nuvem.obraAtual ? '<span class="badge badge-ok">Obra atual</span>' : ''} ${o.teste ? '<span class="badge badge-warn">Dados fictícios</span>' : ''}</div>
          <p class="muted">${esc(o.endereco || 'Endereço não informado')}</p>
          <p class="muted">${o.responsavel ? 'Responsável: ' + esc(o.responsavel) : 'Responsável não informado'}</p>
          <p class="muted">${(o.usuarios || []).length} colaborador(es) liberado(s), além dos gestores</p>
          <div class="btn-row"><button class="btn btn-primary" data-open="${esc(o.id)}" ${o.id === Nuvem.obraAtual || bloqueada(o) ? 'disabled' : ''}>Abrir obra</button><div class="record-actions">${Nuvem.podeGerenciarAcessos(o) && !bloqueada(o) ? `<button class="icon-btn" data-edit="${esc(o.id)}" aria-label="${Nuvem.podeGerenciarObra(o) ? 'Editar' : 'Editar acessos de'} ${esc(o.nome)}" title="Editar">${icon('edit', 'i-sm')}</button>` : ''}${Nuvem.podeGerenciarObra(o) ? `<button class="icon-btn del" data-del="${esc(o.id)}" aria-label="${bloqueada(o) ? 'Retomar exclusão de' : 'Excluir'} ${esc(o.nome)}" title="${bloqueada(o) ? 'Retomar exclusão' : 'Excluir'}">${icon('trash', 'i-sm')}</button>` : ''}</div></div>
        </section>`).join('') || '<div class="card"><p>Nenhuma obra cadastrada nesta empresa.</p></div>'}</div>
      <p class="muted" data-sem-resultados role="status" hidden>Nenhuma obra encontrada.</p>`;
    UI.ligarBuscaCards(root);
    root.querySelector('[data-empresa]')?.addEventListener('change', (e) => { location.hash = '#/obras' + (e.target.value ? '?empresa=' + encodeURIComponent(e.target.value) : ''); });
    root.querySelector('[data-add]')?.addEventListener('click', () => formulario());
    root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const obra = obras.find((o) => o.id === b.dataset.edit);
      if (Nuvem.podeGerenciarObra(obra)) formulario(obra);
      else acessos(obra);
    }));
    root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const obra = obras.find((o) => o.id === b.dataset.del);
      const ok = await confirm({ title: 'Excluir obra?', message: `A obra <b>${esc(obra.nome)}</b> e todos os seus produtos, categorias, funcionários, locais e movimentações serão excluídos permanentemente. Baixe um backup antes de continuar.`, confirmText: 'Excluir obra e dados', danger: true });
      if (!ok) return;
      try { await Nuvem.excluirObra(obra.id); toast('Obra e dados excluídos.'); }
      catch (erro) { toast(erro.message + ' Se a exclusão já começou, use Retomar exclusão.', { error: true, duration: 7000 }); }
    }));
    root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => App.trocarObra(b.dataset.open)));
    root.querySelector('[data-teste]')?.addEventListener('click', () => formulario(null, true));
    const editarId = params.get('editar');
    if (editarId) {
      params.delete('editar');
      history.replaceState(null, '', location.pathname + location.search + '#/obras' + (params.size ? '?' + params : ''));
      const obra = lista.find((o) => o.id === editarId);
      if (obra && !bloqueada(obra) && App.podeDefinirResponsavel(obra.empresaId)) formulario(obra);
    }
  }

  function camposAcessos() {
    return `<form class="form" id="f-acesso"><div class="field"><label for="acesso-email">E-mail do usuário</label><input class="input" type="email" id="acesso-email" name="email" autocomplete="off" maxlength="254" required placeholder="pessoa@empresa.com"></div><button class="btn btn-primary" type="submit">Liberar acesso</button></form>
        <p class="muted">O usuário deve criar sua conta com esse mesmo e-mail e confirmá-lo. A liberação não envia uma mensagem automaticamente.</p><p role="status" data-aviso></p><div class="access-list" data-usuarios></div>`;
  }

  function acessos(obra) {
    openModal({
      title: `Acessos de ${obra.nome}`,
      body: camposAcessos(),
      footer: '<button class="btn btn-outline" data-close>Fechar</button>',
      onMount: (el) => vincularAcessos(el, obra),
    });
  }

  function vincularAcessos(el, obra) {
    let usuarios = [...(obra.usuarios || [])];
    const aviso = el.querySelector('[data-aviso]');
    const lista = el.querySelector('[data-usuarios]');
    function desenhar() {
      lista.innerHTML = usuarios.length ? usuarios.sort().map((email) => `<div class="access-list__row"><span>${esc(email)}</span><button class="btn btn-danger-outline btn-sm" data-remover="${esc(email)}" aria-label="Remover acesso de ${esc(email)}">Remover</button></div>`).join('') : '<p class="muted">Nenhum usuário adicional liberado.</p>';
      lista.querySelectorAll('[data-remover]').forEach((b) => b.addEventListener('click', async () => {
        b.disabled = true;
        try { usuarios = await Nuvem.alterarAcesso(obra.id, b.dataset.remover, false); aviso.textContent = 'Acesso removido desta obra.'; desenhar(); }
        catch (erro) { aviso.textContent = erro.message; b.disabled = false; }
      }));
    }
    desenhar();
    el.querySelector('#f-acesso').addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = e.target.querySelector('[type=submit]');
      b.disabled = true;
      try { usuarios = await Nuvem.alterarAcesso(obra.id, e.target.elements.email.value, true); e.target.reset(); aviso.textContent = 'Acesso liberado para esta obra.'; desenhar(); }
      catch (erro) { aviso.textContent = erro.message; }
      finally { b.disabled = false; }
    });
  }

  function formulario(obra, teste = false) {
    const principal = obra?.id === 'principal';
    const filtro = new URLSearchParams(location.hash.split('?')[1] || '').get('empresa');
    const empresas = App.empresas.filter((e) => !e.excluindo);
    const empresaId = obra?.empresaId || (empresas.some((e) => e.id === filtro) ? filtro : empresas.length === 1 ? empresas[0].id : '');
    openModal({
      title: obra ? 'Editar Obra' : 'Adicionar Obra',
      body: `<form class="form" id="f-obra">
        ${!obra && empresas.length > 1
          ? `<div class="field"><label for="o-empresa">Empresa</label><select class="select" id="o-empresa" name="empresaId" required><option value="">Selecione uma empresa</option>${empresas.map((e) => `<option value="${esc(e.id)}" ${e.id === empresaId ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>`
          : `<input type="hidden" name="empresaId" value="${esc(empresaId)}">`}
        <div class="field"><label for="o-nome">Nome da obra</label><input class="input" id="o-nome" name="nome" maxlength="100" required value="${esc(obra?.nome || (teste ? 'Obra teste' : ''))}" placeholder="Ex.: Residencial das Palmeiras"></div>
        ${principal ? '<p class="muted">Esta obra reúne os dados já existentes no sistema.</p>' : ''}
        <div class="field"><label for="o-endereco">Endereço</label><input class="input" id="o-endereco" name="endereco" maxlength="250" value="${esc(obra?.endereco || '')}"></div>
        <div class="field"><label for="o-responsavel">Responsável</label><input class="input" id="o-responsavel" name="responsavel" maxlength="100" value="${esc(obra?.responsavel || '')}"></div>
        <div data-campo-responsavel hidden><div class="field"><label for="o-email">E-mail do responsável pela obra</label><input class="input" type="email" id="o-email" name="responsavelEmail" maxlength="254" value="${esc(obra?.responsavelEmail || '')}" disabled><small class="muted">Esta conta pode gerenciar os acessos da obra.</small></div></div>
        <p class="login__erro" data-erro role="alert"></p>
      </form>${obra ? `<details class="obra-acessos"><summary>Acessos adicionais</summary>${camposAcessos()}</details>` : ''}`,
      footer: `<button class="btn btn-outline" data-close>Cancelar</button><button class="btn btn-primary" type="submit" form="f-obra">${obra ? 'Salvar' : 'Criar obra'}</button>`,
      onMount(el, close) {
        if (obra) vincularAcessos(el, obra);
        const formulario = el.querySelector('#f-obra');
        const campo = el.querySelector('[data-campo-responsavel]');
        const selecionarEmpresa = formulario.elements.empresaId;
        function atualizarCampoResponsavel() {
          const permitido = App.podeDefinirResponsavel(selecionarEmpresa.value);
          campo.hidden = !permitido;
          formulario.elements.responsavelEmail.disabled = !permitido;
        }
        selecionarEmpresa.addEventListener('change', atualizarCampoResponsavel);
        atualizarCampoResponsavel();
        formulario.addEventListener('submit', async (e) => {
          e.preventDefault();
          const form = new FormData(e.target);
          const dados = { empresaId: selecionarEmpresa.value, nome: String(form.get('nome') || '').trim(), endereco: String(form.get('endereco') || '').trim(), responsavel: String(form.get('responsavel') || '').trim() };
          if (form.has('responsavelEmail')) dados.responsavelEmail = form.get('responsavelEmail').trim().toLowerCase();
          if (!dados.nome) { el.querySelector('[data-erro]').textContent = 'Informe o nome da obra.'; return; }
          const botao = el.querySelector('[form=f-obra]');
          botao.disabled = true;
          try {
            if (obra) await Nuvem.salvarObra(obra.id, dados);
            else await Nuvem.criarObra(dados, teste);
            close();
            toast(obra ? 'Obra atualizada.' : 'Obra criada. Use Abrir obra para acessar.');
          } catch (erro) { el.querySelector('[data-erro]').textContent = erro.message; botao.disabled = false; }
        });
      },
    });
  }
  window.Pages = window.Pages || {};
  Pages.obras = { render };
})();
