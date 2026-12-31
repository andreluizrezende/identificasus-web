# Como contribuir

As regras são as mesmas nos três repositórios do IdentificaSUS e estão no
[`CONTRIBUTING.md` do backend](https://github.com/andreluizrezende/identificasus-backend/blob/main/CONTRIBUTING.md):
o que nunca entra no repositório, o que não se muda sem decisão, como testar e
que documento atualizar.

Antes do pull request, rode:

```bash
npm run typecheck && npm run lint && npm run lint:arquitetura && npm test && npm run build && npm run e2e
```

Software livre, sob a [GPL 3.0 ou posterior](LICENSE).
