import type { ComponentInstance, Project, Rotation, Tube } from '../model/types';
import { BUILTIN_TYPES, DEFAULT_MATERIALS } from './builtin';

/** Demo setup: two diluters in series, three instruments, and a drawn dilution air line. */
export function exampleProject(): Project {
  const components: ComponentInstance[] = [];
  const tubes: Tube[] = [];
  const add = (id: string, typeId: string, x: number, y: number, label: string, params = {}, rotation: Rotation = 0) => {
    const type = BUILTIN_TYPES.find((t) => t.id === typeId)!;
    components.push({ id, typeId, x, y, rotation, label, params: { ...type.params, ...params } });
  };
  const tube = (from: string, to: string, materialId: string, diameter: number) => {
    const [fc, fp] = from.split('.');
    const [tc, tp] = to.split('.');
    const n = tubes.length + 1;
    tubes.push({
      id: `t${n}`, name: `T${n}`, from: { component: fc, port: fp }, to: { component: tc, port: tp },
      materialId, diameter, length: null, waypoints: [],
    });
  };

  add('inlet', 'inlet', 60, 190, 'Inlet');
  add('sa', 'splitter', 210, 190, 'Splitter A');
  add('d1', 'diluter', 380, 190, 'Diluter 1', { mode: 'line' });
  add('sb', 'splitter', 560, 190, 'Splitter B');
  add('d2', 'diluter', 720, 190, 'Diluter 2', { mode: 'ratio', ratio: 8 });
  // The generic instruments stand in when components.js is missing.
  const have = (id: string, generic: string) => (BUILTIN_TYPES.some((t) => t.id === id) ? id : generic);
  add('smps', have('tsi3938', 'smps'), 930, 190, 'SMPS', { flow: 0.8 });
  add('cpc', have('tsi3775', 'cpc'), 210, 390, 'CPC', { flow: 1.0 }, 90);
  add('opc', have('tsi3330', 'opc'), 560, 390, 'OPC', { flow: 1.2 }, 90);
  add('hepa', 'filter', 110, 70, 'HEPA');
  add('mfc', 'mfc', 280, 70, 'MFC', { flow: 1.17 });

  tube('inlet.out', 'sa.l', 'ss', 6);
  tube('sa.b', 'cpc.in', 'ss', 4);
  tube('sa.r', 'd1.in', 'csil', 4);
  tube('d1.out', 'sb.l', 'csil', 4);
  tube('sb.b', 'opc.in', 'csil', 4);
  tube('sb.r', 'd2.in', 'csil', 4);
  tube('d2.out', 'smps.in', 'csil', 4);
  tube('hepa.b', 'mfc.in', 'ptfe', 4);
  tube('mfc.out', 'd1.dil', 'ptfe', 4);

  return { version: 2, components, tubes, materials: DEFAULT_MATERIALS, customTypes: [], nextTube: tubes.length + 1 };
}
