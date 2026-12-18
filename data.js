/**
 * Datos Maestros — Evaluador Conceptual Nexus 601 (UAO Ingeniería Biomédica)
 * Matriz QFD exacta (10 criterios), 4 Conceptos de Diseño con explicaciones semánticas,
 * secuencias de simulación interactiva y registros semilla del Excel original.
 */

const ADMIN_CREDENTIALS = {
  user: 'admin',
  pass: 'nexus601'
};

// URL /exec de Google Apps Script para sincronización remota automática en todos los dispositivos
const DEFAULT_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbyZydyNu_uYftRp8khhkw5qX_it8TSFeKU6oz0DN-Bh7WTb_kJ9T-CgWQTfjts3aYH5/exec';

const RATING_SCALE = [
  { value: 0, label: 'No cumple', short: '0', desc: 'Ausente o no resuelve el criterio', color: 'rose' },
  { value: 1, label: 'Muy bajo', short: '1', desc: 'Cumplimiento mínimo o deficiente', color: 'orange' },
  { value: 2, label: 'Bajo', short: '2', desc: 'Cumplimiento parcial con limitaciones claras', color: 'amber' },
  { value: 3, label: 'Aceptable', short: '3', desc: 'Cumple lo básico de forma funcional', color: 'yellow' },
  { value: 4, label: 'Bueno', short: '4', desc: 'Cumple muy bien y aporta valor didáctico', color: 'sky' },
  { value: 5, label: 'Excelente', short: '5', desc: 'Solución sobresaliente para el laboratorio', color: 'emerald' }
];

const QFD_CRITERIA = [
  {
    id: 'c1',
    num: 1,
    name: 'Barreras físicas / circuitos de protección',
    weight: 0.071,
    weightPct: '7.1%',
    guide: 'Aislamiento del usuario frente a tensión de red, robustez de carcasa, fusibles/disyuntores y protección contra errores de conexión.'
  },
  {
    id: 'c2',
    num: 2,
    name: 'Interfaz guiada y escenarios de prueba',
    weight: 0.195,
    weightPct: '19.5%',
    guide: 'Claridad de pantalla, controles e indicadores para guiar paso a paso al estudiante durante pruebas IEC 60601-1 / IEC 62353.'
  },
  {
    id: 'c3',
    num: 3,
    name: 'Verificación previa automática',
    weight: 0.125,
    weightPct: '12.5%',
    guide: 'Capacidad del sistema para validar conexiones, estado de tierra, polaridad y alertas luminosas/sonoras antes de energizar la prueba.'
  },
  {
    id: 'c4',
    num: 4,
    name: 'Documentación de módulos',
    weight: 0.076,
    weightPct: '7.6%',
    guide: 'Facilidad para entender, documentar y enseñar la arquitectura abierta (subsistemas, pines, diagramas y electrónica interna).'
  },
  {
    id: 'c5',
    num: 5,
    name: 'Registro y exportación de pruebas',
    weight: 0.095,
    weightPct: '9.5%',
    guide: 'Facilidad para transferir datos de las prácticas (USB, Wi-Fi o Bluetooth) hacia PC/informes de laboratorio.'
  },
  {
    id: 'c6',
    num: 6,
    name: 'Panel docente / herramientas de supervisión',
    weight: 0.100,
    weightPct: '10.0%',
    guide: 'Visibilidad y control para que el profesor supervise la práctica, verifique estados a distancia o configure escenarios de falla.'
  },
  {
    id: 'c7',
    num: 7,
    name: 'Diseño económico y modular',
    weight: 0.105,
    weightPct: '10.5%',
    guide: 'Costo accesible de fabricación, disponibilidad de repuestos comerciales y facilidad de ampliar o intercambiar módulos.'
  },
  {
    id: 'c8',
    num: 8,
    name: 'Marcado y avisos de alcance educativo',
    weight: 0.067,
    weightPct: '6.7%',
    guide: 'Rotulación clara de bornes, polaridad, símbolos IEC, estados visuales y señalización inequívoca de uso didáctico.'
  },
  {
    id: 'c9',
    num: 9,
    name: 'Simuladores / cargas protegidas',
    weight: 0.119,
    weightPct: '11.9%',
    guide: 'Integración de red de medición (MD), manejo de partes aplicadas (ECG 10 derivaciones) y rutas protegidas de prueba.'
  },
  {
    id: 'c10',
    num: 10,
    name: 'Procedimientos de mantenimiento',
    weight: 0.048,
    weightPct: '4.8%',
    guide: 'Facilidad para abrir el equipo, reemplazar fusibles, calibrar, inspeccionar componentes y reparar sin herramientas especiales.'
  }
];

const CONCEPTS = [
  {
    id: 'd1',
    index: 1,
    shortName: 'Concepto 1',
    title: 'Estación de Sobremesa ABS — Clásico de Laboratorio',
    tagline: 'Aprender · Medir · Comprender',
    accent: 'cyan',
    summary: 'Equipo de sobremesa con chasis inclinado en ABS industrial de alta resistencia. Combina pantalla LCD frontal, selector rotativo dedicado (A / V / Ω), perilla SEL/PUSH, matriz frontal de 10 bornes ECG codificados por color, toma DUT lateral, compartimento superior para accesorios y salida USB.',
    specs: [
      'Carcasa ABS industrial (220×180×140 mm)',
      'Pantalla LCD 16×2 inclinada',
      'Selector rotativo A / V / Ω + Perilla SEL/PUSH',
      'Matriz frontal ECG (10) + Bornes + / - / Tierra',
      'Toma AC DUT lateral + Puerto USB + Buzzer',
      'ATmega2560 + Relés electromecánicos + Fusible'
    ],
    renders: [
      { src: 'assets/render_diseno1.png', label: 'Render 3D — Vista Isométrica Principal' }
    ],
    bocetos: [
      { src: 'assets/boceto_diseno1.png?v=manual2', label: 'Boceto a Mano — Concepto 1 (Principal + Circuito Interno)' }
    ],
    usoImg: { src: 'assets/uso_diseno1.png?v=qfd2', label: 'Lámina de Uso, Interacción y Criterios QFD — Concepto 1' },
    videoMp4: 'assets/video_diseno1.mp4',
    hasRealVideo: true,
    semanticCriteria: {
      c1: 'Chasis cerrado en ABS industrial resistente a impactos que aísla por completo la red AC interna; incorpora interruptor general I/O frontal, fusible de protección en portafusible y toma DUT lateral separada de los bornes de baja tensión.',
      c2: 'Panel inclinado ergonómico con pantalla LCD legible a 30–50 cm y flujo táctil muy familiar para laboratorio: selector físico rotativo dedicado (A, V, Ω) más perilla SEL/PUSH que guía cada paso sin menús complejos.',
      c3: 'Antes de ejecutar la medición, el sistema valida el estado de encendido y continuidad mediante el LED verde STATUS, alertas sonoras por altavoz/buzzer y mensajes de verificación (`OK` / alerta) en el LCD.',
      c4: 'Arquitectura clásica y fácil de documentar (ATmega2560, relés electromecánicos y cableado directo), con subsistemas bien separados físicamente en el chasis y compartimento superior para guías o sondas.',
      c5: 'Incluye puerto USB frontal directo para enviar registros de corriente de fuga, voltaje y resistencia al computador del laboratorio y generar reportes de práctica, sin depender de redes inalámbricas.',
      c6: 'La pantalla inclinada frontal, el LED de estado y el sonido del buzzer permiten que el docente supervise rápidamente desde el mesón qué modo (A, V u Ω) seleccionó el estudiante y si la prueba pasó.',
      c7: 'Costo intermedio: la carcasa robusta tipo instrumento de sobremesa y los componentes electromecánicos son muy duraderos y estándar, aunque es menos modular y algo más voluminoso que un equipo con módulos desmontables.',
      c8: 'Excelente serigrafía frontal: agrupa claramente `ECG (10)` en dos filas por color estándar, etiqueta `STATUS`, `I/O`, `A / V / Ω`, `SEL/PUSH` y símbolos `+ / - / Tierra` en la cara superior.',
      c9: 'Integra directamente los 10 bornes tipo banana para partes aplicadas ECG, bornera de referencia (`+`, `-`, Tierra) y toma lateral para el equipo bajo prueba (DUT) con conmutación segura por relés.',
      c10: 'Mantenimiento sencillo gracias al acceso por tornillería lateral estándar, componentes comerciales fáciles de conseguir (Arduino/ATmega, relés, fusible de cristal) y compartimento superior integrado.'
    },
    rescuableAttributes: [
      { id: 'd1_panel_inclinado', label: 'Panel frontal inclinado ergonómico (fácil lectura sentado)' },
      { id: 'd1_selector_avo', label: 'Selector físico rotativo dedicado A / V / Ω' },
      { id: 'd1_matriz_ecg_frontal', label: 'Matriz ECG (10) frontal rotulada por colores' },
      { id: 'd1_chasis_abs', label: 'Chasis robusto en ABS industrial con compartimento superior' },
      { id: 'd1_toma_lateral', label: 'Toma DUT separada en el lateral del equipo' },
      { id: 'd1_usb_buzzer', label: 'Puerto USB frontal + Buzzer audible + LED STATUS' }
    ],
    simulation: {
      baseRender: 'assets/render_diseno1.png',
      steps: [
        {
          step: 1,
          title: 'Encender el analizador (Interruptor I/O)',
          caption: 'El estudiante acciona el interruptor general I/O frontal. El LED verde STATUS se enciende confirmando alimentación segura y autochequeo inicial.',
          telemetry: { mode: 'AUTOCHEQUEO', value: 'SISTEMA OK', status: 'ok', detail: 'Red 120V AC · Tierra verificada' },
          hotspot: { x: 14, y: 67, label: 'I/O + LED STATUS' },
          lcd: { x: 17, y: 31, w: 23, h: 12, rot: 11, text: 'NEXUS 601 READY\nAutotest: OK' },
          effects: ['power-led']
        },
        {
          step: 2,
          title: 'Conectar el Equipo Bajo Prueba (DUT)',
          caption: 'Se conecta el cable de poder del equipo electromédico (DUT) en la toma lateral aislada, manteniendo separados los cables de potencia de la zona frontal.',
          telemetry: { mode: 'ACOPLE DUT', value: '120.2 V AC', status: 'info', detail: 'Toma lateral energizada controlada' },
          hotspot: { x: 87, y: 49, label: 'Toma AC DUT' },
          lcd: { x: 17, y: 31, w: 23, h: 12, rot: 11, text: 'DUT Detectado\n120.2V · PE OK' },
          effects: ['dut-plug']
        },
        {
          step: 3,
          title: 'Conectar cables ECG / Partes Aplicadas',
          caption: 'Se insertan las sondas tipo banana en la matriz frontal ECG (10) codificada por color y en los bornes superiores (+ / - / Tierra) según el protocolo.',
          telemetry: { mode: 'PARTES APLICADAS', value: '10/10 ECG', status: 'info', detail: 'RA, LA, LL, RL, V1–V6 acoplados' },
          hotspot: { x: 46, y: 70, label: 'Matriz ECG (10)' },
          lcd: { x: 17, y: 31, w: 23, h: 12, rot: 11, text: 'ECG 10 Leads OK\nSeleccione Modo' },
          effects: ['ecg-front']
        },
        {
          step: 4,
          title: 'Seleccionar modo de prueba (A, V, Ω)',
          caption: 'Con la perilla selectora física se elige la magnitud a evaluar: Corriente de fuga (A), Voltaje (V) o Continuidad/Aislamiento (Ω).',
          telemetry: { mode: 'MODO: FUGA AC (A)', value: 'IEC 60601-1', status: 'warn', detail: 'Selector en posición A (Fuga)' },
          hotspot: { x: 55, y: 41, label: 'Selector A / V / Ω' },
          lcd: { x: 17, y: 31, w: 23, h: 12, rot: 11, text: 'Modo: Fuga AC\nListo -> PUSH' },
          effects: ['knob-mode']
        },
        {
          step: 5,
          title: 'Confirmar prueba (SEL/PUSH) y registrar por USB',
          caption: 'Al presionar SEL/PUSH el analizador ejecuta la medición, emite confirmación sonora y muestra el resultado en pantalla listo para exportar por USB.',
          telemetry: { mode: 'RESULTADO FUGA AC', value: '0.12 mA — OK', status: 'ok', detail: 'Límite < 0.50 mA · Enviado vía USB' },
          hotspot: { x: 64, y: 44, label: 'SEL/PUSH + USB' },
          lcd: { x: 17, y: 31, w: 23, h: 12, rot: 11, text: 'Fuga AC: 0.12mA\n[PASS] USB OK' },
          effects: ['knob-push', 'usb-sync']
        }
      ]
    }
  },
  {
    id: 'd2',
    index: 2,
    shortName: 'Concepto 2',
    title: 'Analizador Modular Minimalista + Anillo NeoPixel',
    tagline: 'Modular · Intuitivo · Didáctico',
    accent: 'indigo',
    summary: 'Equipo de perfil bajo impreso en 3D con estética moderna orientada a conectividad IoT (ESP32 + Wi-Fi). Destaca por su módulo ECG (10) desmontable que se acopla mediante 4 pines traseros, teclado matricial 3×3, pantalla ampliada y anillo LED NeoPixel para retroalimentación visual inmediata.',
    specs: [
      'Carcasa perfil bajo en impresión 3D (PLA/PETG)',
      'Módulo ECG (10) acoplable con 4 pines',
      'Pantalla OLED/LCD ampliada + Teclado 3×3',
      'Anillo LED NeoPixel multicolor de estado',
      'Toma DUT integrada + Bornes frontales + / - / Tierra',
      'ESP32 + Relés de estado sólido (SSR) + Wi-Fi + PTC'
    ],
    renders: [
      { src: 'assets/render_diseno2_base.png', label: 'Render 3D — Unidad Principal' },
      { src: 'assets/render_diseno2_modulo_ecg.png', label: 'Render 3D — Módulo ECG Acoplable (4 pines)' }
    ],
    bocetos: [
      { src: 'assets/boceto_diseno2_principal.png?v=manual2', label: 'Boceto a Mano — Concepto 2 (Unidad Principal + Placa PCB)' },
      { src: 'assets/boceto_diseno2_derivadas.png?v=manual2', label: 'Boceto a Mano — Concepto 2 (Conexión de las 10 Derivadas)' }
    ],
    usoImg: { src: 'assets/uso_diseno2.png?v=qfd2', label: 'Lámina de Uso, Interacción y Criterios QFD — Concepto 2' },
    videoMp4: 'assets/video_diseno2.mp4',
    hasRealVideo: true,
    semanticCriteria: {
      c1: 'Usa carcasa cerrada impresa en 3D (PLA/PETG), relés de estado sólido silenciosos y protección rearmable PTC + varistor. Sin embargo, tener la toma DUT en la misma cara superior junto al anillo LED exige cuidado extra con la distancia a las manos.',
      c2: 'Muy intuitivo y moderno: combina pantalla superior amplia, teclado matricial 3×3 para navegar escenarios de prueba guiados y un anillo NeoPixel que cambia de color según la etapa (espera, midiendo, aprobado o falla).',
      c3: 'El ESP32 verifica automáticamente si el módulo ECG de 4 pines está acoplado y realiza chequeos previos indicando anomalías al instante con secuencias de color en el anillo NeoPixel y mensajes en pantalla.',
      c4: 'Su arquitectura modular real (unidad base + módulo ECG acoplable mediante conector de 4 pines) facilita enormemente documentar y enseñar cada bloque funcional de forma independiente.',
      c5: 'Sobresaliente en registro y exportación: el microcontrolador ESP32 con Wi-Fi integrado permite enviar resultados automáticamente a una app web/dashboard o descargar reportes digitales sin cables adicionales.',
      c6: 'Gran potencial para panel docente: gracias a la conectividad Wi-Fi del ESP32 y al anillo luminoso NeoPixel visible desde lejos, el docente puede monitorear el estado de varios grupos en tiempo real.',
      c7: 'Excelente relación costo-modularidad: la carcasa en impresión 3D es económica y replicable en la universidad, y el concepto de módulos enchufables permite agregar nuevas pruebas futuras sin rehacer la base.',
      c8: 'El código de colores en el anillo NeoPixel y en el módulo ECG acoplable es muy claro y didáctico, aunque la superficie minimalista tiene menos etiquetas impresas que un instrumento clásico de sobremesa.',
      c9: 'El módulo acoplable de 10 bornes ECG (1–10 / V1–V6 / RA–RL–LL) y los bornes frontales (+ / - / Tierra) permiten configurar pruebas de partes aplicadas limpiamente, aunque el acople mecánico de 4 pines debe garantizar buen contacto.',
      c10: 'El fusible rearmable PTC reduce reemplazos manuales y las piezas impresas en 3D pueden reimprimirse rápido; sin embargo, al ser compacto de perfil bajo y usar SSR/ESP32, el acceso interno es algo más ajustado.'
    },
    rescuableAttributes: [
      { id: 'd2_anillo_neopixel', label: 'Anillo LED NeoPixel de retroalimentación visual inmediata' },
      { id: 'd2_modulo_ecg_acoplable', label: 'Módulo ECG (10) desmontable y acoplable por pines' },
      { id: 'd2_esp32_wifi', label: 'Conectividad ESP32 + Wi-Fi para telemetría y panel docente' },
      { id: 'd2_teclado_3x3', label: 'Teclado matricial 3×3 para navegación rápida de pruebas' },
      { id: 'd2_impresion_3d', label: 'Carcasa moderna personalizable en impresión 3D (PLA/PETG)' },
      { id: 'd2_ssr_ptc', label: 'Relés de estado sólido silenciosos + protección PTC rearmable' }
    ],
    simulation: {
      baseRender: 'assets/render_diseno2_base.png',
      extraRender: 'assets/render_diseno2_modulo_ecg.png',
      steps: [
        {
          step: 1,
          title: 'Acoplar el módulo ECG desmontable (4 pines)',
          caption: 'Se inserta la barra modular de 10 derivaciones ECG en los 4 receptáculos posteriores de la unidad base. El ESP32 detecta el módulo automáticamente.',
          telemetry: { mode: 'DETECCIÓN MODULAR', value: 'ECG-10 CONECTADO', status: 'info', detail: 'Acople mecánico 4 pines verificado' },
          hotspot: { x: 64, y: 21, label: 'Acople Módulo ECG' },
          lcd: { x: 52, y: 17, w: 23, h: 12, rot: 22, text: 'Modulo ECG: OK\n10 Canales Act.' },
          effects: ['attach-ecg']
        },
        {
          step: 2,
          title: 'Conectar Equipo Bajo Prueba (DUT)',
          caption: 'Se conecta el enchufe del equipo biomédico en la toma DUT integrada en el panel superior junto al indicador NeoPixel.',
          telemetry: { mode: 'ALIMENTACIÓN DUT', value: '120.0 V AC', status: 'info', detail: 'Protección PTC + Varistor activa' },
          hotspot: { x: 52, y: 56, label: 'Toma DUT Superior' },
          lcd: { x: 52, y: 17, w: 23, h: 12, rot: 22, text: 'DUT Listo 120V\nPulse Encendido' },
          effects: ['dut-top']
        },
        {
          step: 3,
          title: 'Encender y navegar con Teclado 3×3',
          caption: 'Se presiona el botón de enclavamiento izquierdo y con el teclado matricial 3×3 se selecciona el escenario guiado (Fuga AC IEC 60601).',
          telemetry: { mode: 'MENÚ GUIADO', value: 'ESCENARIO #2', status: 'warn', detail: 'Teclado 3×3 · Prueba Fuga AC' },
          hotspot: { x: 49, y: 38, label: 'Teclado 3×3 + Power' },
          lcd: { x: 52, y: 17, w: 23, h: 12, rot: 22, text: '2. Fuga AC DUT\nVerificando...' },
          effects: ['keypad-press']
        },
        {
          step: 4,
          title: 'Retroalimentación luminosa (Anillo NeoPixel)',
          caption: 'El anillo NeoPixel gira en azul/ámbar durante la medición silenciosa por relés SSR y cambia a verde sólido al aprobar el límite normativo.',
          telemetry: { mode: 'ESTADO NEOPIXEL', value: '0.12 mA — PASS', status: 'ok', detail: 'Anillo verde = Seguro (< 0.50 mA)' },
          hotspot: { x: 37, y: 51, label: 'Anillo LED NeoPixel' },
          lcd: { x: 52, y: 17, w: 23, h: 12, rot: 22, text: 'Fuga AC: 0.12mA\n[PASS] NeoPixel' },
          effects: ['neopixel-glow']
        },
        {
          step: 5,
          title: 'Conectar derivaciones ECG y enviar por Wi-Fi',
          caption: 'Con las derivaciones conectadas al módulo ECG superior y bornes frontales (+/-/Tierra), el ESP32 sube el registro al panel docente por Wi-Fi.',
          telemetry: { mode: 'TELEMETRÍA WI-FI', value: 'REGISTRO SUBIDO', status: 'ok', detail: 'Sincronizado con Panel Docente' },
          hotspot: { x: 38, y: 74, label: 'Bornes + / - / Tierra' },
          lcd: { x: 52, y: 17, w: 23, h: 12, rot: 22, text: 'Wi-Fi Sync OK\nReporte Guardado' },
          effects: ['neopixel-glow', 'wifi-sync']
        }
      ]
    }
  },
  {
    id: 'd3',
    index: 3,
    shortName: 'Concepto 3',
    title: 'Caja Didáctica Abierta (MDF + Acrílico + Sinóptico LED)',
    tagline: 'Abierto · Visual · Didáctico',
    accent: 'amber',
    summary: 'Propuesta enfocada en máxima transparencia educativa y bajo costo. Construida en MDF cortado a láser con ventanas de acrílico transparente que revelan un panel sinóptico LED frontal del circuito activo IEC 60601 (fuga a tierra / red MD). Opera con display de 7 segmentos, interruptor toggle, DIP switch y cables jumper.',
    specs: [
      'Carcasa MDF corte láser + Acrílico transparente',
      'Panel frontal sinóptico LED (Circuito activo IEC 60601)',
      'Display 7 segmentos (4 dígitos) + Interruptor Toggle',
      'Selector DIP Switch (TEST MODE) de 8 posiciones',
      '10 salidas ECG por cables jumper + Entrada AC IEC',
      'Raspberry Pi Pico + Multiplexor + Breaker térmico'
    ],
    renders: [
      { src: 'assets/render_diseno3.png', label: 'Render 3D — Vista Isométrica con Panel Sinóptico' }
    ],
    bocetos: [
      { src: 'assets/boceto_diseno3.png?v=manual2', label: 'Boceto a Mano — Concepto 3 (Carcasa Híbrida + PCB/Proto)' }
    ],
    usoImg: { src: 'assets/uso_diseno3.png?v=qfd2', label: 'Lámina de Uso, Interacción y Criterios QFD — Concepto 3' },
    videoMp4: 'assets/video_diseno3.mp4',
    hasRealVideo: true,
    semanticCriteria: {
      c1: 'Cuenta con entrada AC IEC lateral, interruptor auxiliar y breaker térmico; sin embargo, la estructura en MDF/acrílico y los cables jumper expuestos en la parte superior ofrecen menor aislamiento mecánico y robustez que una carcasa ABS industrial.',
      c2: 'Su gran valor pedagógico está en el panel sinóptico LED frontal que ilumina la ruta de corriente y la red MD en vivo; no obstante, el display de 7 segmentos solo muestra cifras (sin texto guía) y el DIP switch requiere memorizar códigos de prueba.',
      c3: 'Las comprobaciones previas son mayormente manuales: los LEDs básicos y el sinóptico indican rutas activas o fallas simuladas (SFC), pero carece de mensajes guiados paso a paso que bloqueen errores antes de medir.',
      c4: 'Sobresaliente en transparencia didáctica: al ser abierta con acrílico transparente y diagrama esquemático iluminado en el frente, el estudiante comprende visualmente cómo circula la corriente y cómo se arma el circuito interno.',
      c5: 'Posee conectividad básica (Bluetooth/serial desde Raspberry Pi Pico), pero no tiene una interfaz integrada de gestión de reportes en pantalla, por lo que el registro depende totalmente de software externo.',
      c6: 'El panel sinóptico iluminado permite al docente explicar en clase la ruta de falla a tierra (IEC 60601) frente a varios estudiantes, aunque la configuración manual por DIP switch dificulta la supervisión digital centralizada.',
      c7: 'El concepto más económico y fácil de fabricar en cualquier taller universitario: paneles de MDF/acrílico en corte láser, tornillería común, Raspberry Pi Pico, DIP switch y cables jumper de muy bajo costo.',
      c8: 'El diagrama frontal titulado "CIRCUITO ELÉCTRICO ACTIVO — FUGA A TIERRA (IEC 60601)" comunica inmediatamente su carácter 100% formativo, aunque los cables jumper sueltos requieren mejor rotulación para evitar confusiones.',
      c9: 'Sobresale como simulador didáctico visual de cargas protegidas y red MD (cuerpo humano IEC 60601), haciendo visible la falla de primera condición (SFC); sin embargo, los conectores jumper son más frágiles que bornes banana de 4 mm.',
      c10: 'Máxima facilidad de mantenimiento: sus tapas atornilladas en acrílico/MDF permiten abrir, inspeccionar, cambiar jumpers o reemplazar cualquier componente electrónico en cuestión de minutos.'
    },
    rescuableAttributes: [
      { id: 'd3_sinoptico_led', label: 'Panel sinóptico LED que ilumina la ruta activa IEC 60601 / Red MD' },
      { id: 'd3_acrilico_visible', label: 'Ventana de acrílico transparente para ver electrónica interna' },
      { id: 'd3_bajo_costo', label: 'Fabricación muy económica y rápida (corte láser / bajo costo)' },
      { id: 'd3_mantenimiento_facil', label: 'Acceso directo con tornillos para mantenimiento y reparación fácil' },
      { id: 'd3_conector_iec', label: 'Conector de entrada AC estándar tipo IEC C14 lateral' },
      { id: 'd3_7seg_contraste', label: 'Lectura numérica de alto contraste (7 segmentos rojo)' }
    ],
    simulation: {
      baseRender: 'assets/render_diseno3.png',
      steps: [
        {
          step: 1,
          title: 'Conectar alimentación AC (Entrada IEC lateral)',
          caption: 'Se conecta el cable de poder estándar en el conector IEC C14 lateral, protegido por breaker térmico interno.',
          telemetry: { mode: 'ALIMENTACIÓN IEC', value: '120 V AC', status: 'info', detail: 'Conector IEC C14 + Breaker térmico' },
          hotspot: { x: 23, y: 58, label: 'Conector AC IEC' },
          sevenSeg: { x: 34, y: 31, text: '----' },
          effects: ['iec-power']
        },
        {
          step: 2,
          title: 'Encender el equipo (Interruptor Toggle ON/OFF)',
          caption: 'Se acciona la palanca metálica ON/OFF en la tapa superior. El display rojo de 7 segmentos se enciende indicando listo para prueba.',
          telemetry: { mode: 'ENCENDIDO', value: '0.00 mA', status: 'ok', detail: 'Toggle ON · Display 7 segmentos activo' },
          hotspot: { x: 42, y: 42, label: 'Toggle ON/OFF' },
          sevenSeg: { x: 34, y: 31, text: '0.00' },
          effects: ['seg-on']
        },
        {
          step: 3,
          title: 'Seleccionar modo de prueba (DIP Switch)',
          caption: 'Se configuran los micro-interruptores del bloque TEST MODE para activar el escenario de Fuga a Tierra con Red MD (IEC 60601).',
          telemetry: { mode: 'TEST MODE (DIP)', value: 'SFC: TIERRA', status: 'warn', detail: 'Combinación DIP: Fuga a Tierra' },
          hotspot: { x: 54, y: 35, label: 'DIP Switch' },
          sevenSeg: { x: 34, y: 31, text: 'F-01' },
          effects: ['seg-on', 'dip-active']
        },
        {
          step: 4,
          title: 'Visualizar circuito activo (Panel Sinóptico LED)',
          caption: 'A través del acrílico frontal, los LEDs del diagrama sinóptico se iluminan mostrando el flujo activo de corriente y la simulación de falla en la Red MD.',
          telemetry: { mode: 'SINÓPTICO ACTIVO', value: '0.12 mA', status: 'ok', detail: 'Flujo verde + Ruta Red MD iluminada' },
          hotspot: { x: 59, y: 67, label: 'Panel Sinóptico LED' },
          sevenSeg: { x: 34, y: 31, text: '0.12' },
          effects: ['seg-on', 'synoptic-flow']
        },
        {
          step: 5,
          title: 'Conectar cables jumper ECG y bornes de medición',
          caption: 'Se conectan las 10 líneas jumper de colores y los bornes frontales (+ / - / Tierra) para verificar la medición en vivo y enviarla por Bluetooth.',
          telemetry: { mode: 'MEDICIÓN COMPLETADA', value: '0.12 mA — OK', status: 'ok', detail: 'Ruta verificada visualmente en LED' },
          hotspot: { x: 70, y: 18, label: '10 Salidas Jumper ECG' },
          sevenSeg: { x: 34, y: 31, text: '0.12' },
          effects: ['seg-on', 'synoptic-flow', 'jumpers-glow']
        }
      ]
    }
  },
  {
    id: 'd4',
    index: 4,
    shortName: 'Concepto 4',
    title: 'Cubo Compacto Monocontrol — SEL/PUSH',
    tagline: 'Compacto · Intuitivo · Monocontrol',
    accent: 'emerald',
    summary: 'Concepto ultracompacto tipo cubo vertical en ABS oscuro de acabado profesional. Centraliza toda la operación en una sola perilla rotativa con pulsador (SEL/PUSH) y pantalla LCD frontal ampliada, ubicando los 15 bornes banana en una matriz superior ordenada y la toma DUT + bornes de referencia en la cara trasera.',
    specs: [
      'Carcasa cúbica compacta ABS oscuro de alta durabilidad',
      'Matriz superior organizada de 15 bornes banana',
      'Pantalla LCD frontal ampliada de alta visibilidad',
      'Control rotativo único (SEL/PUSH) + Botón auxiliar lateral',
      'Vista trasera: Toma DUT + Bornes (+ / - / Tierra)',
      'Puerto USB frontal + Altavoz + Interruptor I/O lateral'
    ],
    renders: [
      { src: 'assets/render_diseno4_frontal.png', label: 'Render 3D — Vista Frontal y Superior' },
      { src: 'assets/render_diseno4_trasera.png', label: 'Render 3D — Vista Trasera (Toma DUT y Bornes)' }
    ],
    bocetos: [
      { src: 'assets/boceto_diseno4.png?v=manual2', label: 'Boceto a Mano — Concepto 4 (Frontal, Trasera y Placa Interna)' }
    ],
    usoImg: { src: 'assets/uso_diseno4.png?v=qfd2', label: 'Lámina de Uso, Interacción y Criterios QFD — Concepto 4' },
    videoMp4: 'assets/video_diseno4.mp4',
    hasRealVideo: true,
    semanticCriteria: {
      c1: 'Carcasa cúbica completamente cerrada en polímero resistente que protege toda la electrónica; ubica la toma AC del DUT en la cara trasera (lejos de las manos del estudiante al operar el frente) y cuenta con interruptor I/O lateral y disyuntor térmico.',
      c2: 'Interfaz sumamente limpia y ágil: una pantalla LCD ampliada combinada con una única perilla rotativa (girar para navegar, presionar para confirmar SEL/PUSH) elimina el desorden visual y reduce errores de operación.',
      c3: 'La pantalla amplia permite desplegar un resumen claro previo a la prueba (`Tierra: OK 120V`, `[SEL/PUSH: Iniciar]`), complementado por LED indicador frontal y altavoz de alerta ante conexiones anormales.',
      c4: 'Su arquitectura interna en bloques apilados (ATmega2560 + relés + Buck DC-DC) es sólida y documentable, aunque el formato cúbico cerrado es menos "transparente" visualmente para el estudiante que un panel abierto.',
      c5: 'Muy fuerte en registro y exportación: ofrece puerto USB frontal de acceso inmediato (más opción Bluetooth en la arquitectura) para descargar los registros de prueba con mínimo esfuerzo.',
      c6: 'La pantalla frontal vertical de buen tamaño y el LED/altavoz permiten al docente verificar resultados a distancia; al concentrar todo en menús monocontrol, se puede habilitar un submenú protegido para el docente.',
      c7: 'Su formato compacto ahorra espacio en mesones de laboratorio y facilita el transporte entre salones, aunque una carcasa cúbica de acabado comercial con 15 bornes superiores tiene mayor densidad de ensamblaje y menor modularidad externa.',
      c8: 'Panel frontal despejado con iconos claros (`SEL/PUSH`, altavoz, LED) y 15 bornes superiores organizados por columnas de color, aunque requiere rotulación explícita en la tapa superior para identificar cada derivación ECG y alcance educativo.',
      c9: 'Dispone de una matriz superior de 15 bornes banana (suficiente para 10 derivaciones ECG + canales auxiliares/cargas protegidas) y bornes traseros de referencia (+ / - / Tierra), aunque conectar muchos cables arriba puede congestionar la parte superior.',
      c10: 'El acceso por panel lateral facilita la inspección, pero la alta densidad interna dentro del cubo compacto hace que el cableado de los 15 bornes superiores y la toma trasera requiera mayor cuidado durante mantenimiento.'
    },
    rescuableAttributes: [
      { id: 'd4_monocontrol', label: 'Control único rotativo SEL/PUSH (interfaz limpia sin saturar)' },
      { id: 'd4_toma_trasera', label: 'Toma AC DUT en cara trasera (separa alto voltaje del usuario)' },
      { id: 'd4_formato_compacto', label: 'Formato cúbico compacto fácil de guardar y transportar' },
      { id: 'd4_lcd_ampliada', label: 'Pantalla LCD frontal vertical ampliada de alta lectura' },
      { id: 'd4_15_bornes', label: 'Matriz superior de 15 bornes banana por colores' },
      { id: 'd4_usb_frontal', label: 'Puerto USB frontal directo + altavoz integrado' }
    ],
    simulation: {
      baseRender: 'assets/render_diseno4_frontal.png',
      extraRender: 'assets/render_diseno4_trasera.png',
      steps: [
        {
          step: 1,
          title: 'Encender el equipo (Interruptor I/O lateral)',
          caption: 'Se acciona el interruptor general lateral I/O. La pantalla LCD frontal ampliada enciende y muestra el diagnóstico inicial de alimentación.',
          telemetry: { mode: 'INICIO DEL SISTEMA', value: 'Tierra: OK 120V', status: 'ok', detail: 'Interruptor lateral ON · Autotest OK' },
          hotspot: { x: 75, y: 63, label: 'Interruptor I/O Lateral' },
          lcd: { x: 25, y: 29, w: 26, h: 19, rot: 12, text: 'NEXUS 601 v4\nTierra: OK 120V\n[SEL/PUSH: Menu]' },
          effects: ['cube-power']
        },
        {
          step: 2,
          title: 'Conectar cables en la matriz superior (15 bornes)',
          caption: 'El estudiante conecta las derivaciones ECG y sondas de prueba en la cuadrícula superior de 15 bornes banana ordenados por color.',
          telemetry: { mode: 'MATRIZ SUPERIOR', value: '15 BORNES LISTOS', status: 'info', detail: 'Conexión vertical ordenada por color' },
          hotspot: { x: 52, y: 15, label: 'Matriz 15 Bornes' },
          lcd: { x: 25, y: 29, w: 26, h: 19, rot: 12, text: 'Bornes ECG: OK\nGire SEL/PUSH\npara elegir' },
          effects: ['top-jacks']
        },
        {
          step: 3,
          title: 'Girar perilla SEL/PUSH para navegar menú',
          caption: 'Con una sola mano se gira el encoder rotativo central para desplazarse por las pruebas IEC 60601 / 62353 en la pantalla ampliada.',
          telemetry: { mode: 'NAVEGACIÓN MONOCONTROL', value: '> FUGA AC (A)', status: 'warn', detail: 'Rotación encoder SEL/PUSH' },
          hotspot: { x: 38, y: 69, label: 'Girar SEL/PUSH' },
          lcd: { x: 25, y: 29, w: 26, h: 19, rot: 12, text: '> 1. Fuga AC\n  2. Tierra PE\n  3. Aislamiento' },
          effects: ['encoder-spin']
        },
        {
          step: 4,
          title: 'Presionar (PUSH) para confirmar y medir',
          caption: 'Al hundir la perilla SEL/PUSH inicia la prueba automática. El LED y altavoz confirman la ejecución y el LCD muestra el valor medido.',
          telemetry: { mode: 'MEDICIÓN ACTIVA', value: '0.12 mA — OK', status: 'ok', detail: 'Límite IEC cumplido · Pitido OK' },
          hotspot: { x: 38, y: 69, label: 'Hundir PUSH' },
          lcd: { x: 25, y: 29, w: 26, h: 19, rot: 12, text: 'Fuga AC: 0.12mA\nTierra: OK 120V\n[PASS] USB Ready' },
          effects: ['encoder-push']
        },
        {
          step: 5,
          title: 'Vista trasera: Toma DUT protegida + Exportación USB',
          caption: 'La toma del Equipo Bajo Prueba (DUT) y los bornes (+ / - / Tierra) quedan aislados en la cara trasera, manteniendo despejado el panel de control y el USB frontal.',
          telemetry: { mode: 'ACOPLE TRASERO + USB', value: 'EXPORTADO USB', status: 'ok', detail: 'Toma trasera aislada · Datos guardados' },
          hotspot: { x: 30, y: 74, label: 'Toma DUT Trasera' },
          useExtraRender: true,
          effects: ['rear-dut']
        }
      ]
    }
  }
];

/**
 * 3 evaluaciones ya existentes en el Google Sheet original (disponibles para importar desde Admin)
 */
const EXCEL_SEED_RECORDS = [
  {
    id: 'seed_excel_1',
    timestamp: '2026-12-10T14:20:00.000Z',
    source: 'Excel Original (Usuario 1)',
    evaluator: {
      name: 'Ana Maria Sanchez Benavides',
      role: 'Docente',
      area: 'Importado desde Matriz Excel'
    },
    ratings: {
      d1: { c1: 5, c2: 4, c3: 4, c4: 5, c5: 4, c6: 4, c7: 3, c8: 5, c9: 4, c10: 4 },
      d2: { c1: 4, c2: 5, c3: 5, c4: 5, c5: 4, c6: 5, c7: 4, c8: 4, c9: 4, c10: 4 },
      d3: { c1: 2, c2: 3, c3: 2, c4: 3, c5: 2, c6: 3, c7: 5, c8: 2, c9: 5, c10: 5 },
      d4: { c1: 4, c2: 4, c3: 4, c4: 4, c5: 5, c6: 4, c7: 3, c8: 4, c9: 3, c10: 3 }
    },
    attributes: {
      d1: ['d1_chasis_abs', 'd1_matriz_ecg_frontal'],
      d2: ['d2_anillo_neopixel', 'd2_modulo_ecg_acoplable', 'd2_esp32_wifi'],
      d3: ['d3_sinoptico_led', 'd3_bajo_costo', 'd3_mantenimiento_facil'],
      d4: ['d4_usb_frontal', 'd4_monocontrol']
    },
    comments: {
      d1: '', d2: '', d3: '', d4: ''
    }
  },
  {
    id: 'seed_excel_2',
    timestamp: '2026-12-10T15:05:00.000Z',
    source: 'Excel Original (Usuario 4)',
    evaluator: {
      name: 'Maximiliano Mosquera',
      role: 'Estudiante',
      area: 'Importado desde Matriz Excel'
    },
    ratings: {
      d1: { c1: 5, c2: 5, c3: 5, c4: 5, c5: 5, c6: 4, c7: 5, c8: 5, c9: 4, c10: 5 },
      d2: { c1: 5, c2: 4, c3: 4, c4: 5, c5: 5, c6: 4, c7: 4, c8: 5, c9: 5, c10: 3 },
      d3: { c1: 5, c2: 3, c3: 4, c4: 5, c5: 5, c6: 3, c7: 3, c8: 5, c9: 5, c10: 4 },
      d4: { c1: 5, c2: 4, c3: 4, c4: 5, c5: 4, c6: 4, c7: 3, c8: 5, c9: 4, c10: 3 }
    },
    attributes: {
      d1: ['d1_panel_inclinado', 'd1_selector_avo', 'd1_chasis_abs'],
      d2: ['d2_anillo_neopixel', 'd2_modulo_ecg_acoplable'],
      d3: ['d3_sinoptico_led', 'd3_acrilico_visible'],
      d4: ['d4_toma_trasera']
    },
    comments: {
      d1: '', d2: '', d3: '', d4: ''
    }
  },
  {
    id: 'seed_excel_3',
    timestamp: '2026-12-10T16:10:00.000Z',
    source: 'Excel Original (Usuario 5)',
    evaluator: {
      name: 'Miguel Andres Hidalgo Valderrama',
      role: 'Estudiante',
      area: 'Importado desde Matriz Excel'
    },
    ratings: {
      d1: { c1: 5, c2: 4, c3: 4, c4: 4, c5: 3, c6: 4, c7: 3, c8: 5, c9: 4, c10: 4 },
      d2: { c1: 4, c2: 5, c3: 5, c4: 5, c5: 4, c6: 4, c7: 4, c8: 4, c9: 4, c10: 4 },
      d3: { c1: 2, c2: 2, c3: 2, c4: 3, c5: 1, c6: 3, c7: 5, c8: 2, c9: 5, c10: 5 },
      d4: { c1: 4, c2: 4, c3: 4, c4: 4, c5: 5, c6: 4, c7: 3, c8: 4, c9: 3, c10: 3 }
    },
    attributes: {
      d1: ['d1_chasis_abs', 'd1_matriz_ecg_frontal'],
      d2: ['d2_anillo_neopixel', 'd2_teclado_3x3', 'd2_modulo_ecg_acoplable'],
      d3: ['d3_sinoptico_led', 'd3_bajo_costo'],
      d4: ['d4_usb_frontal', 'd4_formato_compacto']
    },
    comments: {
      d1: '', d2: '', d3: '', d4: ''
    }
  }
];
