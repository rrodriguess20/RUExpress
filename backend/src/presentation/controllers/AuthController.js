'use strict';

class AuthController {
  /** @param {import('../../application/AuthService').AuthService} authService */
  constructor(authService) {
    this.authService = authService;
    this.login = this.login.bind(this);
  }

  /** RF012 */
  async login(req, res, next) {
    try {
      const { senha } = req.body;
      await this.authService.autenticar(senha);
      res.json({ autenticado: true });
    } catch (err) { next(err); }
  }
}

module.exports = { AuthController };
