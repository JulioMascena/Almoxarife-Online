(function () {
  const { esc, icon, openModal, toast, confirm } = UI;
  function render(root) {
    if (!Nuvem.perfil?.admin && !Nuvem.perfil?.empresaIds?.length) { root.innerHTML = '<div class="card" role="alert">Você não gerencia nenhuma empresa.</div>'; return; }
    const empresas = App.empresas;
    root.innerHTML = `
      <div class="toolbar filter-toolbar">
        <label class="search">${icon('search')}<input class="input" type="search" placeholder="Buscar empresa…" aria-label="Buscar empresa" data-busca-cards></label>
        <div class="toolbar-actions">${Nuvem.perfil.admin ? `<button class="btn btn-primary" data-add>${icon('plus', 'i-sm')}Adicionar empresa</button>` : '<a class="btn btn-primary" href="#/obras">Gerenciar obras</a>'}</div>
      </div>
      <p class="muted mt-0">${Nuvem.perfil.admin ? 'O responsável pode criar e gerenciar as obras e os acessos somente dentro da própria empresa.' : 'Você pode criar obras e liberar colaboradores nas empresas sob sua responsabilidade.'}</p>
      <div class="grid grid-3">${empresas.map((e) => `
        <section class="card obra-card" data-texto-busca="${esc([e.nome, e.responsavelEmail].filter(Boolean).join(' '))}"><div class="obra-card__heading">${icon('users')}<h3>${esc(e.nome)}</h3></div>
          <p class="muted">${e.responsavelEmail ? 'Responsável: ' + esc(e.responsavelEmail) : 'Responsável a definir pelo administrador geral'}</p>
          <p>${App.obras.filter((o) => o.empresaId === e.id).length} obra(s)</p>
          <div class="btn-row"><a class="btn btn-primary" href="#/obras?empresa=${encodeURIComponent(e.id)}">Ver obras</a><div class="record-actions">${!e.excluindo ? `<button class="icon-btn" data-edit="${esc(e.id)}" aria-label="Editar ${esc(e.nome)}" title="Editar">${icon('edit', 'i-sm')}</button>` : '<span class="badge badge-warn">Exclusão em andamento</span>'}${Nuvem.perfil.admin ? `<button class="icon-btn del" data-del="${esc(e.id)}" aria-label="${e.excluindo ? 'Retomar exclusão de' : 'Excluir'} ${esc(e.nome)}" title="${e.excluindo ? 'Retomar exclusão' : 'Excluir'}">${icon('trash', 'i-sm')}</button>` : ''}</div></div>
        </section>`).join('') || '<div class="card"><p>Nenhuma empresa cadastrada. Adicione a primeira empresa para cadastrar suas obras.</p></div>'}</div>
      <p class="muted" data-sem-resultados role="status" hidden>Nenhuma empresa encontrada.</p>`;
    UI.ligarBuscaCards(root);
    root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const empresa = empresas.find((e) => e.id === b.dataset.del);
      const ok = await confirm({ title: 'Excluir empresa e suas obras?', message: `A empresa <b>${esc(empresa.nome)}</b>, todas as suas obras e os dados de cada obra serão excluídos permanentemente. Baixe os backups das obras antes de continuar.`, confirmText: 'Excluir empresa e obras', danger: true });
      if (!ok) return;
      try { await Nuvem.excluirEmpresa(empresa.id); toast('Empresa, obras e dados excluídos.'); }
      catch (erro) { toast(erro.message + ' Se a exclusão já começou, use Retomar exclusão.', { error: true, duration: 7000 }); }
    }));
    root.querySelector('[data-add]')?.addEventListener('click', () => formulario());
    root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => formulario(empresas.find((e) => e.id === b.dataset.edit))));
  }
  function formulario(empresa) {
    openModal({
      title: empresa ? 'Editar Empresa' : 'Adicionar Empresa',
      body: `<form class="form" id="f-empresa"><div class="field"><label for="e-nome">Nome da empresa</label><input class="input" id="e-nome" name="nome" maxlength="100" required value="${esc(empresa?.nome || '')}"></div><div class="field"><label for="e-responsavel">E-mail do responsável</label><input class="input" type="email" id="e-responsavel" name="responsavelEmail" maxlength="254" required ${Nuvem.perfil.admin ? '' : 'readonly'} value="${esc(empresa?.responsavelEmail || '')}"></div><p class="muted">O responsável usa sua própria conta com e-mail confirmado. O administrador geral define ou altera o responsável.</p><p class="login__erro" data-erro role="alert"></p></form>`,
      footer: '<button class="btn btn-outline" data-close>Cancelar</button><button class="btn btn-primary" type="submit" form="f-empresa">Salvar empresa</button>',
      onMount(el, close) {
        el.querySelector('form').addEventListener('submit', async (evento) => {
          evento.preventDefault();
          const form = new FormData(evento.target);
          const dados = { nome: form.get('nome'), responsavelEmail: form.get('responsavelEmail') };
          const botao = el.querySelector('[type=submit]');
          botao.disabled = true;
          try { if (empresa) await Nuvem.salvarEmpresa(empresa.id, dados); else await Nuvem.criarEmpresa(dados); close(); toast('Empresa salva.'); }
          catch (erro) { el.querySelector('[data-erro]').textContent = erro.message; botao.disabled = false; }
        });
      },
    });
  }
  window.Pages = window.Pages || {};
  Pages.empresas = { render };
})();
