/** O e-mail ja pertence a outra conta. Colisao no indice profissional_email_unico. */
export class EmailJaCadastrado extends Error {
  constructor() {
    super("e-mail já cadastrado");
    this.name = "EmailJaCadastrado";
  }
}
