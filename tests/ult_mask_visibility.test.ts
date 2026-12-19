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
  it('preserves Veto permanent corrupted viewer-right (-X) arm in fullGeometry while isolating Evolution carapace/mask (mat 5 + mat 6) into ultOverlayGeometry', () => {
    const veto = loadAgentVmeshFile('veto');
    assert.ok(veto, 'veto.vmesh must parse');
    assert.ok(veto.ultOverlayGeometry, 'veto must produce separated ultOverlayGeometry');

    const normalMats = new Set(veto.fullGeometry.groups.map((g) => g.materialIndex));
    const ultMats = new Set(veto.ultOverlayGeometry.groups.map((g) => g.materialIndex));

    assert.equal(normalMats.has(5), true, 'Normal Veto must retain matCategory 5 corrupted -X (viewer-right) arm');
    assert.equal(normalMats.has(6), false, 'Normal Veto must NOT include matCategory 6 (Evolution mutated body shell)');
    assert.equal(normalMats.has(0), true, 'Normal Veto must keep matCategory 0 (normal body/face)');
    assert.equal(normalMats.has(2), true, 'Normal Veto must keep matCategory 2 (hair)');
    assert.equal(ultMats.has(5), true, 'Veto ultOverlayGeometry must contain matCategory 5');
    assert.equal(ultMats.has(6), true, 'Veto ultOverlayGeometry must contain matCategory 6');

    // Verify all mat=5 triangles kept in normal fullGeometry strictly belong to his -X (viewer's right) arm
    const pos = veto.fullGeometry.getAttribute('position');
    const idx = veto.fullGeometry.getIndex()!;
    const g5 = veto.fullGeometry.groups.find((g) => g.materialIndex === 5)!;
    assert.ok(g5.count / 3 >= 7000, `Normal Veto must keep full corrupted arm (~7,316 tris, got ${g5.count / 3})`);
    for (let k = g5.start; k < g5.start + g5.count; k += 3) {
      const cx = (pos.getX(idx.getX(k)) + pos.getX(idx.getX(k + 1)) + pos.getX(idx.getX(k + 2))) / 3;
      assert.ok(cx < -0.15, `Normal Veto mat=5 must only include -X arm (found cx=${cx.toFixed(3)})`);
    }
    assert.ok(veto.leftArmGeometry && veto.rightArmGeometry, 'Veto must extract both 1P arms');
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

  it('keeps Viper lower mouth mask and normal eyes in fullGeometry while isolating upper ULT helmet/yellow eye slits into ultOverlayGeometry', () => {
    const viper = loadAgentVmeshFile('viper');
    assert.ok(viper, 'viper.vmesh must parse');
    assert.ok(viper.ultOverlayGeometry, 'viper must produce separated ultOverlayGeometry');

    const ultTris = (viper.ultOverlayGeometry.getIndex()?.count ?? 0) / 3;
    assert.ok(
      ultTris >= 4500 && ultTris <= 6500,
      `Viper upper ULT helmet + yellow eye slits should contain ~5,394 triangles (got ${ultTris})`
    );

    const normalMats = new Set(viper.fullGeometry.groups.map((g) => g.materialIndex));
    assert.equal(normalMats.has(0), true, 'Normal Viper must keep body, lower mouth mask, and normal green eyes');
    assert.equal(normalMats.has(2), true, 'Normal Viper must keep hair');
    assert.equal(normalMats.has(3), false, 'Viper must omit opaque matCategory 3 eye cover that occludes her green irises');
    assert.equal(normalMats.has(5), true, 'Normal Viper must keep belt/canister gear (matCategory 5)');

    // Verify lower mouth mask shell (58,070..58,747) remains in fullGeometry while yellow ULT eyes (88,002..88,065) live in ultOverlayGeometry
    const fullIdx = viper.fullGeometry.getIndex()!;
    let fullMouthMaskTris = 0;
    let fullYellowUltEyeTris = 0;
    for (let k = 0; k < fullIdx.count; k += 3) {
      const a = fullIdx.getX(k), b = fullIdx.getX(k + 1), c = fullIdx.getX(k + 2);
      const minV = Math.min(a, b, c), maxV = Math.max(a, b, c);
      if (minV >= 58070 && maxV <= 86867 && minV <= 58747) fullMouthMaskTris++;
      if (minV >= 88002 && maxV <= 88065) fullYellowUltEyeTris++;
    }
    assert.ok(fullMouthMaskTris >= 200, `Viper lower mouth mask must remain always visible in fullGeometry (got ${fullMouthMaskTris})`);
    assert.equal(fullYellowUltEyeTris, 0, 'Yellow ULT eye slits must NOT appear in normal fullGeometry');

    const ultIdx = viper.ultOverlayGeometry.getIndex()!;
    let ultYellowEyeTris = 0;
    for (let k = 0; k < ultIdx.count; k += 3) {
      const a = ultIdx.getX(k), b = ultIdx.getX(k + 1), c = ultIdx.getX(k + 2);
      if (Math.min(a, b, c) >= 88002 && Math.max(a, b, c) <= 88065) ultYellowEyeTris++;
    }
    assert.equal(ultYellowEyeTris, 86, 'Yellow ULT eye slits (86 tris) must reside in ultOverlayGeometry');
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
