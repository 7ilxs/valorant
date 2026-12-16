import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseVmeshBuffer } from '../src/game/vmeshLoader';
import { buildAgentModel } from '../src/game/models';

function loadAgentVmeshFile(slug: string) {
  const buf = fs.readFileSync(`public/models/agents/${slug}.vmesh`);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return parseVmeshBuffer(ab, true, slug);
}

describe('Veto, Yoru, and Viper Ultimate-only Mask & Shell Separation', () => {
  it('removes Veto Evolution carapace/mask (mat 5) and mutated body shell (mat 6) from normal fullGeometry into ultOverlayGeometry', () => {
    const veto = loadAgentVmeshFile('veto');
    assert.ok(veto, 'veto.vmesh must parse');
    assert.ok(veto.ultOverlayGeometry, 'veto must produce separated ultOverlayGeometry');

    const normalMats = new Set(veto.fullGeometry.groups.map((g) => g.materialIndex));
    const ultMats = new Set(veto.ultOverlayGeometry.groups.map((g) => g.materialIndex));

    assert.equal(normalMats.has(5), false, 'Normal Veto must NOT include matCategory 5 (Evolution mask/carapace)');
    assert.equal(normalMats.has(6), false, 'Normal Veto must NOT include matCategory 6 (Evolution mutated body shell)');
    assert.equal(normalMats.has(0), true, 'Normal Veto must keep matCategory 0 (normal body/face)');
    assert.equal(normalMats.has(2), true, 'Normal Veto must keep matCategory 2 (hair)');
    assert.equal(ultMats.has(5), true, 'Veto ultOverlayGeometry must contain matCategory 5');
    assert.equal(ultMats.has(6), true, 'Veto ultOverlayGeometry must contain matCategory 6');
  });

  it('removes Yoru Dimensional Drift Oni Mask (mat 5) from normal fullGeometry into ultOverlayGeometry', () => {
    const yoru = loadAgentVmeshFile('yoru');
    assert.ok(yoru, 'yoru.vmesh must parse');
    assert.ok(yoru.ultOverlayGeometry, 'yoru must produce separated ultOverlayGeometry');

    const normalMats = new Set(yoru.fullGeometry.groups.map((g) => g.materialIndex));
    const ultMats = new Set(yoru.ultOverlayGeometry.groups.map((g) => g.materialIndex));

    assert.equal(normalMats.has(5), false, 'Normal Yoru must NOT include matCategory 5 (Oni Mask)');
    assert.equal(normalMats.has(0), true, 'Normal Yoru must keep normal unmasked body/face');
    assert.equal(ultMats.has(5), true, 'Yoru ultOverlayGeometry must contain matCategory 5 (Oni Mask)');
  });

  it('removes Viper gas mask shell from her head sub-mesh while preserving her unmasked face, collar, hair, and belt gear', () => {
    const viper = loadAgentVmeshFile('viper');
    assert.ok(viper, 'viper.vmesh must parse');
    assert.ok(viper.ultOverlayGeometry, 'viper must produce separated ultOverlayGeometry');

    const ultTris = (viper.ultOverlayGeometry.getIndex()?.count ?? 0) / 3;
    assert.ok(
      ultTris >= 7000 && ultTris <= 8200,
      `Viper gas mask ultOverlayGeometry should contain ~7,550 triangles (got ${ultTris})`
    );

    const normalMats = new Set(viper.fullGeometry.groups.map((g) => g.materialIndex));
    assert.equal(normalMats.has(0), true, 'Normal Viper must keep body + unmasked human face');
    assert.equal(normalMats.has(2), true, 'Normal Viper must keep hair');
    assert.equal(normalMats.has(5), true, 'Normal Viper must keep belt/canister gear (matCategory 5)');
  });

  it('leaves non-masked agents (e.g. Jett) with ultOverlayGeometry === null', () => {
    const jett = loadAgentVmeshFile('jett');
    assert.ok(jett, 'jett.vmesh must parse');
    assert.equal(jett.ultOverlayGeometry, null, 'Jett should have no ultOverlayGeometry');
  });

  it('keeps Veto, Yoru, and Viper unmasked by default in buildAgentModel and toggles cleanly via setUltimateMaskVisible', () => {
    for (const agentId of ['veto', 'yoru', 'viper'] as const) {
      const bundle = buildAgentModel('attackers', agentId);
      assert.equal(typeof bundle.setUltimateMaskVisible, 'function');
      assert.equal(bundle.isUltimateMaskVisible?.(), false, `${agentId} must start unmasked`);

      bundle.setUltimateMaskVisible?.(true);
      assert.equal(bundle.isUltimateMaskVisible?.(), true, `${agentId} must toggle Ultimate mask ON`);

      bundle.setUltimateMaskVisible?.(false);
      assert.equal(bundle.isUltimateMaskVisible?.(), false, `${agentId} must toggle Ultimate mask OFF`);
    }
  });
});
