// Easy Shapes 1.0.0 · Plugin para Blockbench
(function () {
  'use strict';

  const shapes = {box: 'Caja', sphere: 'Esfera', cylinder: 'Cilindro', cone: 'Cono', pyramid: 'Pirámide', torus: 'Anillo'};
  const TAU = 2 * Math.PI;
  let action, dialog, preview;

  function canAddCube() {
    return Format.cubes !== false && BarItems.add_cube && Condition(BarItems.add_cube.condition);
  }
  function supported() {
    return !!Project && Modes.edit && Format.edit_mode && !Format.image_editor && (Format.meshes || canAddCube());
  }

  // A profile runs from the bottom to the top. Adjacent rings share vertices,
  // including the seam; only the UV coordinates split there.
  function makeMesh(shape, size, detail) {
    const square = shape === 'box' || shape === 'pyramid';
    const sides = square ? 4 : detail;
    const closed = shape === 'torus';
    const profile = [];
    if (closed || shape === 'sphere') {
      const steps = closed ? 4 * Math.round(detail / 8) : detail / 2;
      for (let j = 0; j <= steps; j++) {
        if (closed && j === steps) break;
        if (closed) {
          const angle = TAU * j / steps;
          profile.push([0.68 + 0.32 * Math.cos(angle), Math.sin(angle)]);
        } else {
          const angle = Math.PI * (j / steps - 0.5);
          profile.push([j === 0 || j === steps ? 0 : Math.cos(angle), Math.sin(angle)]);
        }
      }
    } else if (square) {
      profile.push([1, -1], [shape === 'box' ? 1 : 0, 1]);
    } else {
      profile.push([0, -1], [1, -1]);
      if (shape === 'cylinder') profile.push([1, 1]);
      profile.push([0, 1]);
    }

    const vertices = [], faces = [];
    const rings = profile.map(([radius, y]) => {
      const ring = [];
      for (let i = 0; i < (radius ? sides : 1); i++) {
        const angle = TAU * (i + (square ? 0.5 : 0)) / sides;
        const r = square ? radius * Math.SQRT2 : radius;
        ring.push(vertices.length);
        vertices.push([r * Math.cos(angle) * size[0] / 2, y * size[1] / 2, r * Math.sin(angle) * size[2] / 2]);
      }
      return ring;
    });
    if (square) {
      // Reserve two UV islands for the square caps, each with a single quad.
      faces.push({ids: rings[0], uv: [[0, 1], [0.5, 1], [0.5, 0.5], [0, 0.5]]});
      if (shape === 'box') faces.push({ids: rings[1].slice().reverse(), uv: [[0.5, 1], [1, 1], [1, 0.5], [0.5, 0.5]]});
    }
    const bands = closed ? rings.length : rings.length - 1;
    for (let j = 0; j < bands; j++) {
      const low = rings[j], high = rings[(j + 1) % rings.length];
      const uvHeight = square ? 0.5 : 1;
      const v0 = (1 - j / bands) * uvHeight, v1 = (1 - (j + 1) / bands) * uvHeight;
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        const u0 = i / sides, u1 = (i + 1) / sides;
        if (low.length === 1) {
          faces.push({ids: [low[0], high[i], high[next]], uv: [[(u0 + u1) / 2, v0], [u0, v1], [u1, v1]]});
        } else if (high.length === 1) {
          faces.push({ids: [low[i], high[0], low[next]], uv: [[u0, v0], [(u0 + u1) / 2, v1], [u1, v0]]});
        } else {
          faces.push({ids: [low[i], high[i], high[next], low[next]], uv: [[u0, v0], [u0, v1], [u1, v1], [u1, v0]]});
        }
      }
    }
    return {vertices, faces};
  }

  function inside(shape, x, y, z) {
    const radial = x * x + z * z;
    const taper = (1 - y) / 2;
    switch (shape) {
      case 'sphere': return radial + y * y <= 1;
      case 'cylinder': return radial <= 1;
      case 'cone': return radial <= taper * taper;
      case 'pyramid': return Math.max(Math.abs(x), Math.abs(z)) <= taper;
      case 'torus': return ((Math.sqrt(radial) - 0.68) / 0.32) ** 2 + y * y <= 1;
    }
  }
  function makeBoxes(shape, size, detail, integer) {
    const from = size.map(n => -n / 2), to = size.map(n => n / 2);
    if (shape === 'box') return [{from, to}];
    const edges = size.map(length => {
      const count = integer ? Math.min(length, detail) : detail;
      return Array.from({length: count + 1}, (_, i) =>
        (integer ? Math.round(i * length / count) : i * length / count) - length / 2);
    });
    const samples = edges.map((axis, a) => axis.slice(1).map((end, i) => {
      // Sample the axis itself for a cell bordering the tip of a cone.
      if (a !== 1 && axis[i] <= 0 && end >= 0) return 0;
      return (end + axis[i]) / size[a];
    }));
    const boxes = [];
    let previousLayer = new Map();
    for (let y = 0; y < samples[1].length; y++) {
      const rectangles = [];
      let previousRow = new Map();
      for (let z = 0; z < samples[2].length; z++) {
        const row = new Map();
        let start = -1;
        for (let x = 0; x <= samples[0].length; x++) {
          const filled = x < samples[0].length && inside(shape, samples[0][x], samples[1][y], samples[2][z]);
          if (filled && start < 0) start = x;
          if (!filled && start >= 0) {
            const key = start + ',' + x;
            const rect = previousRow.get(key) || {x0: start, x1: x, z0: z};
            if (!previousRow.has(key)) rectangles.push(rect);
            rect.z1 = z + 1;
            row.set(key, rect);
            start = -1;
          }
        }
        previousRow = row;
      }
      const layer = new Map();
      for (const r of rectangles) {
        const key = [r.x0, r.x1, r.z0, r.z1].join(',');
        const box = previousLayer.get(key) || {
          from: [edges[0][r.x0], edges[1][y], edges[2][r.z0]],
          to: [edges[0][r.x1], 0, edges[2][r.z1]]
        };
        if (!previousLayer.has(key)) boxes.push(box);
        box.to[1] = edges[1][y + 1];
        layer.set(key, box);
      }
      previousLayer = layer;
    }
    if (!boxes.length) throw new Error('La forma no cabe en esta cuadrícula. Aumenta el tamaño o el detalle.');
    return boxes;
  }

  function plan(data) {
    const mesh = !!Format.meshes && (data.output !== 'cubes' || !canAddCube());
    const size = data.size, center = data.center, detail = Number(data.detail || 12);
    if (!Object.hasOwn(shapes, data.shape) || ![8, 12, 16, 24].includes(detail)) throw new Error('Elige una forma y un detalle válidos.');
    if (!size?.every(n => Number.isFinite(n) && n > 0) || !center?.every(Number.isFinite)) {
      throw new Error('El tamaño debe ser positivo y la posición debe contener tres números.');
    }
    const integer = Format.integer_size || (Format.box_uv && !Format.optional_box_uv && !Format.box_uv_float_size);
    if (!mesh && integer && !size.every(Number.isInteger)) throw new Error('Este formato necesita dimensiones enteras para los cubos.');
    const geometry = mesh ? makeMesh(data.shape, size, detail) : {boxes: makeBoxes(data.shape, size, detail, integer)};
    return {...geometry, center, name: shapes[data.shape].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()};
  }

  function clearPreview() {
    if (!preview) return;
    preview.removeFromParent();
    preview.geometry.dispose();
    preview.material.dispose();
    preview.dispose?.();
    preview = null;
  }
  function showPreview(p, parent) {
    const material = new THREE.MeshBasicMaterial({color: 0x62b5ff, transparent: true, opacity: 0.55, depthWrite: false});
    if (p.boxes) {
      preview = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, p.boxes.length);
      const matrix = new THREE.Matrix4();
      p.boxes.forEach(({from, to}, i) => {
        matrix.makeScale(...to.map((n, a) => n - from[a])).setPosition(...to.map((n, a) => (n + from[a]) / 2));
        preview.setMatrixAt(i, matrix);
      });
    } else {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(p.vertices.flat(), 3));
      const triangles = [];
      for (const {ids} of p.faces) {
        triangles.push(ids[0], ids[1], ids[2]);
        if (ids.length === 4) triangles.push(ids[0], ids[2], ids[3]);
      }
      geometry.setIndex(triangles);
      preview = new THREE.Mesh(geometry, material);
    }
    preview.name = 'easy_shapes_preview';
    preview.position.fromArray(p.center);
    if (Format.bone_rig && parent) {
      if (parent.getTypeBehavior('use_absolute_position')) preview.position.sub(new THREE.Vector3(...parent.origin));
      parent.mesh.add(preview);
    } else Project.model_3d.add(preview);
  }

  function insert(p, parent) {
    const elements = [], groups = [];
    const texture = Texture.selected || Texture.getDefault();
    Undo.initEdit({elements, groups, outliner: true, selection: true});
    try {
      let container = parent || 'root';
      if ((!parent && Format.bone_rig) || (p.boxes?.length > 1 && !Format.bone_rig)) {
        const group = new Group({name: p.name, origin: p.center.slice()});
        groups.push(group);
        group.addTo(container).init().createUniqueName();
        container = group;
      }
      if (p.boxes) {
        const limiter = !settings.deactivate_size_limit.value && Format.cube_size_limiter;
        for (const [i, box] of p.boxes.entries()) {
          const cube = new Cube({name: p.boxes.length === 1 ? p.name : p.name + '_' + (i + 1),
            from: box.from.map((n, a) => n + p.center[a]), to: box.to.map((n, a) => n + p.center[a]),
            origin: p.center.slice(), autouv: 1, box_uv: Format.optional_box_uv ? false : Format.box_uv});
          elements.push(cube);
          for (const face of Object.values(cube.faces)) face.texture = texture?.uuid || false;
          cube.addTo(container).init();
          if (!cube.box_uv) cube.mapAutoUV();
        }
        if (limiter && elements.some(c => limiter.test(c))) {
          throw new Error('La forma supera los límites de este formato. Reduce el tamaño o cambia el centro.');
        }
      } else {
        const mesh = new Mesh({name: p.name, origin: p.center.slice(), vertices: {}});
        elements.push(mesh);
        const keys = mesh.addVertices(...p.vertices);
        const w = texture?.getUVWidth() || Project.texture_width, h = texture?.getUVHeight() || Project.texture_height;
        for (const face of p.faces) {
          const vertices = face.ids.map(id => keys[id]);
          const uv = Object.fromEntries(vertices.map((key, i) => [key, [face.uv[i][0] * w, face.uv[i][1] * h]]));
          mesh.addFaces(new MeshFace(mesh, {vertices, uv, texture: texture?.uuid || false}));
        }
        mesh.addTo(container).init();
      }
      unselectAll();
      if (groups.length) groups[0].select();
      else elements.forEach(e => e.markAsSelected());
      updateSelection();
      Canvas.updateView({elements, element_aspects: {transform: true, geometry: true, faces: true, uv: true}});
      Undo.finishEdit('Easy Shapes: crear forma');
    } catch (e) { Undo.cancelEdit(true); throw e; }
  }

  function closeDialog() {
    clearPreview();
    dialog?.cancel();
    dialog = null;
  }
  function openDialog() {
    if (dialog) { dialog.focus(); return; }
    const project = Project, parent = getCurrentGroup();
    const center = parent ? parent.origin.slice() : (Format.centered_grid ? [0, 0, 0] : [8, 0, 8]);
    center[1] += 4;
    const status = document.createElement('p');
    status.setAttribute('aria-live', 'polite');
    function refresh(data) {
      clearPreview();
      try {
        const p = plan(data);
        status.textContent = p.boxes ? (p.boxes.length === 1 ? '1 cubo editable.' : `${p.boxes.length} cubos editables.`) : `Malla de ${p.faces.length} caras.`;
        if (data.preview) showPreview(p, parent);
      } catch (e) { status.textContent = e.message; }
    }
    dialog = new Dialog({id: 'easy_shapes_dialog', title: 'Easy Shapes', width: 430, darken: false,
      buttons: ['Crear', 'Cancelar'], lines: [status],
      form: {
        shape: {label: 'Forma', type: 'select', options: shapes, value: 'sphere'},
        output: {label: 'Geometría', type: 'select', options: {mesh: 'Malla editable', cubes: 'Cubos'},
          value: Format.meshes ? 'mesh' : 'cubes', condition: () => !!Format.meshes && !!canAddCube()},
        size: {label: 'Tamaño (X, Y, Z)', type: 'vector', dimensions: 3, value: [8, 8, 8]},
        center: {label: 'Centro (X, Y, Z)', type: 'vector', dimensions: 3, value: center},
        detail: {label: 'Detalle', type: 'select', options: {8: 'Bajo', 12: 'Medio', 16: 'Alto', 24: 'Muy alto'},
          value: '12', condition: data => data.shape !== 'box' && (data.shape !== 'pyramid' || data.output === 'cubes')},
        preview: {label: 'Vista previa', type: 'checkbox', value: true}
      },
      onFormChange: refresh,
      onConfirm(data) {
        try {
          if (Project !== project || !supported() || (parent && !Group.all.includes(parent))) throw new Error('Vuelve a abrir Easy Shapes desde el grupo o proyecto de destino.');
          insert(plan(data), parent);
        } catch (e) { status.textContent = e.message; return false; }
      },
      onClose() { clearPreview(); dialog = null; }
    });
    dialog.show();
    if (window.innerWidth >= 1000) dialog.object.style.left = '20px';
    refresh(dialog.getFormResult());
  }

  Plugin.register('easy_shapes', {
    title: 'Easy Shapes', author: 'Pavito', icon: 'category', version: '1.0.0', variant: 'both', min_version: '5.0.0',
    description: 'Crea formas 3D como mallas editables o conjuntos de cubos según el formato del proyecto.',
    onload() {
      action = new Action('easy_shapes_create', {name: 'Easy Shapes: crear forma…', icon: 'category',
        category: 'edit', condition: supported, click: openDialog});
      MenuBar.addAction(action, 'tools');
      Blockbench.on('select_project', closeDialog);
      Blockbench.on('close_project', closeDialog);
    },
    onunload() {
      closeDialog();
      action.delete();
      Blockbench.removeListener('select_project', closeDialog);
      Blockbench.removeListener('close_project', closeDialog);
    }
  });
})();
