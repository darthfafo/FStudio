# FStudio

Placas, historias y reels para redes con tu marca, en un minuto. Es el Estudio de FNews como página suelta: no hace falta un portal, una cuenta ni un servidor.

**Todo pasa en el navegador.** La foto, el video y el logo no se suben a ningún lado. La marca (logo, nombre, color, estilo y usuarios) queda guardada en ese navegador para la próxima vez.

## Qué hace

1. **Texto**: título, copete (ej. "ÚLTIMO MOMENTO") y, si querés, una bajada. El título se acomoda solo: el tamaño más grande que entra, en renglones parejos.
2. **Fondo**: una foto o un video. Se pueden elegir, arrastrar a la vista previa o pegar (Ctrl/Cmd + V). Se acomodan arrastrando, con las flechas y con el zoom.
3. **Formato**: post 4:5, cuadrada, historia/reel 9:16 u horizontal 16:9. Hay guías con lo que tapa Instagram en las historias y lo que se ve en la grilla del perfil.
4. **Diseño**: 10 diseños, todos con tu foto en miniatura. También se pueden cambiar el tamaño del título y los colores de fondo y letras.
5. **Tu marca**: logo (y uno para fondos oscuros), nombre, color principal (si no elegís uno, sale del logo), estilo de letra (Moderno, Clásico, Noche o Deportivo), dirección web y usuarios de Instagram y X.
6. **Publicar**: descarga la imagen en JPG o el reel en MP4 (H.264 + AAC, listo para Instagram), y arma el texto para Instagram, Facebook, X, WhatsApp, Threads y TikTok.

El reel se graba con WebCodecs: anda en Chrome, Edge y Safari actualizados.

## Cómo se arma

- `src/lib/placas.ts`: los 10 diseños. Cada uno arma dos capas SVG (abajo y arriba) y deja un recuadro para la foto o el video.
- `src/lib/letras.ts`: las letras (Exo 2, Libre Franklin y Source Serif 4) se convierten en trazos con opentype.js, así la placa sale igual en cualquier equipo.
- `src/lib/marca.ts`: la marca guardada en el navegador y el análisis del logo (su color y si es claro u oscuro).
- `src/lib/copys.ts`: los textos para cada red.
- `src/lib/encuadre.ts`: el encuadre de la foto (punto central y zoom).
- `src/main.ts`: la página: pasos, vista previa en `<canvas>`, descarga y reel.

## Uso

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # el sitio queda en dist/
```

`dist/` es un sitio estático con direcciones relativas: se puede subir a cualquier hosting (Hostinger, GitHub Pages, Netlify, Cloudflare Pages) o a una carpeta de un sitio que ya exista.
