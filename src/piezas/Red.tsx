/* Si algo falla de verdad en una pantalla, se ve esto en vez de una pantalla en blanco */
import { Component } from "react";
import type { ReactNode } from "react";

export class Red extends Component<{ children: ReactNode }, { fallo: boolean }> {
  override state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  override render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <div className="marco"><i className="cielo" aria-hidden="true" />
        <div className="app centro"><div className="tarjeta aparte entra" role="alert">
          <h1 className="nombre">Algo falló</h1>
          <p className="texto-2">Vuelve a abrir la app para seguir.</p>
          <button className="boton claro toca" onClick={() => { history.replaceState(null, ""); location.reload(); }}>Volver a abrir</button>
        </div></div>
      </div>
    );
  }
}
