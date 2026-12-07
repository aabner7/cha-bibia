/* ============================================================
   PIX EXTRAS
   ------------------------------------------------------------
   Guarda no banco os Pix que não são de um presente da lista:
   o "outro valor" e a participação no bolão. Assim eles
   aparecem na área administrativa e entram na soma.

   Isto só ANOTA que a pessoa gerou o Pix. Quem marca como
   "recebido" é você, depois de ver o dinheiro no extrato.
   ============================================================ */
window.registrarPixExtra = async function (tipo, nome, valor) {
  try {
    var conexao = await window.carregarFirestore();
    if (!conexao) return;                      // modo demonstração
    var fs = conexao.fs;
    await fs.addDoc(fs.collection(conexao.banco, 'pixExtras'), {
      tipo:     tipo,                          // 'livre' ou 'bolao'
      nome:     String(nome || '').replace(/\s+/g, ' ').trim(),
      valor:    Number(valor),
      status:   'aguardando',
      criadoEm: fs.serverTimestamp(),
    });
  } catch (e) {
    // Se a anotação falhar, o Pix em si continua funcionando.
    console.error('Não consegui anotar o Pix extra', e);
  }
};
