/**
 * Pure-TypeScript TFLite FlatBuffer runner tailored for `assets/ai/yamnet.tflite`.
 * Runs completely offline without external CDNs or native modules on Web browsers,
 * Web Workers, and Node.js test environments.
 */
import { fftRadix2 } from './audioDspAnalysis';

type TensorTypeCode = 0 | 2 | 8 | 9; // 0=FLOAT32, 2=INT32, 8=COMPLEX64, 9=INT8

type QuantParams = {
  scales: Float32Array;
  zeroPoints: Int32Array;
  quantizedDim: number;
};

type ParsedTensor = {
  shape: number[];
  type: TensorTypeCode;
  data: Uint8Array;
  quant: QuantParams;
};

type ParsedOp = {
  builtinCode: number;
  inputs: number[];
  outputs: number[];
  padding: number;
  strideW: number;
  strideH: number;
  activation: number;
};

export type YamnetTfliteGraph = {
  tensors: ParsedTensor[];
  ops: ParsedOp[];
  inputTensorIndex: number;
  outputTensorIndex: number;
  embeddingTensorIndex: number;
};

function readTable(dv: DataView, buf: Uint8Array, pos: number) {
  const vtableRel = dv.getInt32(pos, true);
  const vtable = pos - vtableRel;
  const vlen = dv.getUint16(vtable, true);

  const fieldOffset = (idx: number): number => {
    const off = 4 + idx * 2;
    if (off >= vlen) return 0;
    const rel = dv.getUint16(vtable + off, true);
    return rel === 0 ? 0 : pos + rel;
  };

  return {
    u8(idx: number, def = 0): number {
      const f = fieldOffset(idx);
      return f ? dv.getUint8(f) : def;
    },
    u32(idx: number, def = 0): number {
      const f = fieldOffset(idx);
      return f ? dv.getUint32(f, true) : def;
    },
    i32(idx: number, def = 0): number {
      const f = fieldOffset(idx);
      return f ? dv.getInt32(f, true) : def;
    },
    ref(idx: number): number {
      const f = fieldOffset(idx);
      return f ? f + dv.getUint32(f, true) : 0;
    },
    vecRefs(idx: number): number[] {
      const p = this.ref(idx);
      if (!p) return [];
      const len = dv.getUint32(p, true);
      const out: number[] = new Array(len);
      for (let i = 0; i < len; i += 1) {
        const elem = p + 4 + i * 4;
        out[i] = elem + dv.getUint32(elem, true);
      }
      return out;
    },
    vecI32(idx: number): number[] {
      const p = this.ref(idx);
      if (!p) return [];
      const len = dv.getUint32(p, true);
      const out: number[] = new Array(len);
      for (let i = 0; i < len; i += 1) {
        out[i] = dv.getInt32(p + 4 + i * 4, true);
      }
      return out;
    },
    vecF32(idx: number): Float32Array {
      const p = this.ref(idx);
      if (!p) return new Float32Array(0);
      const len = dv.getUint32(p, true);
      const out = new Float32Array(len);
      for (let i = 0; i < len; i += 1) {
        out[i] = dv.getFloat32(p + 4 + i * 4, true);
      }
      return out;
    },
    vecI64AsI32(idx: number): Int32Array {
      const p = this.ref(idx);
      if (!p) return new Int32Array(0);
      const len = dv.getUint32(p, true);
      const out = new Int32Array(len);
      for (let i = 0; i < len; i += 1) {
        out[i] = dv.getInt32(p + 4 + i * 8, true);
      }
      return out;
    },
    bytes(idx: number): Uint8Array {
      const p = this.ref(idx);
      if (!p) return new Uint8Array(0);
      const len = dv.getUint32(p, true);
      return new Uint8Array(buf.buffer, buf.byteOffset + p + 4, len);
    },
    str(idx: number): string {
      const raw = this.bytes(idx);
      if (raw.length === 0) return '';
      if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8').decode(raw);
      }
      let s = '';
      for (let i = 0; i < raw.length; i += 1) s += String.fromCharCode(raw[i]);
      return s;
    },
  };
}

export function parseYamnetTfliteModel(buffer: ArrayBuffer): YamnetTfliteGraph {
  const bytes = new Uint8Array(buffer);
  if (
    bytes.length < 16 ||
    bytes[4] !== 0x54 ||
    bytes[5] !== 0x46 ||
    bytes[6] !== 0x4c ||
    bytes[7] !== 0x33
  ) {
    throw new Error('Invalid TFLite model buffer.');
  }

  const dv = new DataView(buffer);
  const rootOffset = dv.getUint32(0, true);
  const model = readTable(dv, bytes, rootOffset);

  const opCodes = model.vecRefs(1).map((pos) => {
    const t = readTable(dv, bytes, pos);
    const deprecated = t.u8(0, 0);
    const builtin = t.i32(3, 0);
    return deprecated !== 127 ? deprecated : builtin;
  });

  const buffers = model.vecRefs(4).map((pos) => readTable(dv, bytes, pos).bytes(0));
  const subgraphs = model.vecRefs(2);
  if (subgraphs.length === 0) {
    throw new Error('TFLite model has no subgraphs.');
  }
  const sg = readTable(dv, bytes, subgraphs[0]);

  let embeddingTensorIndex = -1;
  const tensors: ParsedTensor[] = sg.vecRefs(0).map((pos, idx) => {
    const t = readTable(dv, bytes, pos);
    const shape = t.vecI32(0);
    const type = t.u8(1, 0) as TensorTypeCode;
    const bufIdx = t.u32(2, 0);
    const name = t.str(3);
    if (name.includes('layer28/reduce_mean') && !name.includes('reduction_indices')) {
      embeddingTensorIndex = idx;
    }
    const qPos = t.ref(4);
    let quant: QuantParams = {
      scales: new Float32Array(0),
      zeroPoints: new Int32Array(0),
      quantizedDim: 0,
    };
    if (qPos) {
      const qt = readTable(dv, bytes, qPos);
      quant = {
        scales: qt.vecF32(2),
        zeroPoints: qt.vecI64AsI32(3),
        quantizedDim: qt.i32(4, 0),
      };
    }
    return {
      shape,
      type,
      data: buffers[bufIdx] ?? new Uint8Array(0),
      quant,
    };
  });

  const ops: ParsedOp[] = sg.vecRefs(3).map((pos) => {
    const op = readTable(dv, bytes, pos);
    const opCodeIndex = op.u32(0, 0);
    const builtinCode = opCodes[opCodeIndex] ?? -1;
    const inputs = op.vecI32(1);
    const outputs = op.vecI32(2);
    const optPos = op.ref(4);
    let padding = 0;
    let strideW = 1;
    let strideH = 1;
    let activation = 0;
    if (optPos) {
      const opt = readTable(dv, bytes, optPos);
      if (builtinCode === 3) {
        // Conv2DOptions
        padding = opt.u8(0, 0);
        strideW = opt.i32(1, 1);
        strideH = opt.i32(2, 1);
        activation = opt.u8(3, 0);
      } else if (builtinCode === 4) {
        // DepthwiseConv2DOptions
        padding = opt.u8(0, 0);
        strideW = opt.i32(1, 1);
        strideH = opt.i32(2, 1);
        activation = opt.u8(4, 0);
      }
    }
    return { builtinCode, inputs, outputs, padding, strideW, strideH, activation };
  });

  const sgInputs = sg.vecI32(1);
  const sgOutputs = sg.vecI32(2);
  if (sgInputs.length === 0 || sgOutputs.length === 0) {
    throw new Error('TFLite subgraph missing input or output tensor.');
  }

  return {
    tensors,
    ops,
    inputTensorIndex: sgInputs[0],
    outputTensorIndex: sgOutputs[0],
    embeddingTensorIndex,
  };
}

function asFloat32(data: Uint8Array): Float32Array {
  if (data.byteOffset % 4 === 0) {
    return new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
  }
  return new Float32Array(data.slice().buffer);
}

function asInt32(data: Uint8Array): Int32Array {
  if (data.byteOffset % 4 === 0) {
    return new Int32Array(data.buffer, data.byteOffset, data.byteLength / 4);
  }
  return new Int32Array(data.slice().buffer);
}

function asInt8(data: Uint8Array): Int8Array {
  return new Int8Array(data.buffer, data.byteOffset, data.byteLength);
}

function applyFusedActivationFloat(value: number, activation: number): number {
  if (activation === 1) return value > 0 ? value : 0; // RELU
  if (activation === 3) return value < 0 ? 0 : value > 6 ? 6 : value; // RELU6
  return value;
}

export function runYamnetTflitePatch(
  graph: YamnetTfliteGraph,
  waveformPatch: Float32Array,
): { scores: Float32Array; embedding?: Float32Array } {
  const ctx = createYamnetRunState(graph, waveformPatch);
  for (const op of graph.ops) {
    executeYamnetOp(graph, op, ctx);
  }
  return finalizeYamnetRunState(graph, ctx);
}

function yieldMacrotask(): Promise<void> {
  if (typeof MessageChannel !== 'undefined') {
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.onmessage = null;
        resolve();
      };
      channel.port2.postMessage(undefined);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Time-sliced async YAMNet execution yielding every `frameBudgetMs` via MessageChannel
 * so browser audio playback and UI remain responsive without requiring bundler worker config.
 */
export async function runYamnetTflitePatchAsync(
  graph: YamnetTfliteGraph,
  waveformPatch: Float32Array,
  frameBudgetMs = 12,
): Promise<{ scores: Float32Array; embedding?: Float32Array }> {
  const ctx = createYamnetRunState(graph, waveformPatch);
  const now = () =>
    typeof globalThis.performance?.now === 'function'
      ? globalThis.performance.now()
      : Date.now();
  let sliceStart = now();

  for (const op of graph.ops) {
    executeYamnetOp(graph, op, ctx);
    if (now() - sliceStart >= frameBudgetMs) {
      await yieldMacrotask();
      sliceStart = now();
    }
  }
  return finalizeYamnetRunState(graph, ctx);
}

type YamnetRunContext = {
  f32Slots: Map<number, Float32Array>;
  i8Slots: Map<number, Int8Array>;
  i32Slots: Map<number, Int32Array>;
  getF32: (idx: number) => Float32Array;
  getI8: (idx: number) => Int8Array;
  getI32: (idx: number) => Int32Array;
};

function createYamnetRunState(
  graph: YamnetTfliteGraph,
  waveformPatch: Float32Array,
): YamnetRunContext {
  const f32Slots = new Map<number, Float32Array>();
  const i8Slots = new Map<number, Int8Array>();
  const i32Slots = new Map<number, Int32Array>();

  const getF32 = (idx: number): Float32Array => {
    const existing = f32Slots.get(idx);
    if (existing) return existing;
    const t = graph.tensors[idx];
    if (t.type === 0 && t.data.byteLength > 0) {
      const view = asFloat32(t.data);
      f32Slots.set(idx, view);
      return view;
    }
    if (t.type === 9 && t.data.byteLength > 0) {
      const i8 = asInt8(t.data);
      const out = new Float32Array(i8.length);
      const { scales, zeroPoints } = t.quant;
      if (scales.length <= 1) {
        const s = scales[0] ?? 1;
        const zp = zeroPoints[0] ?? 0;
        for (let i = 0; i < i8.length; i += 1) out[i] = (i8[i] - zp) * s;
      } else {
        // Per-channel quantization along axis 0 (for Conv2D) or axis 3 (for DepthwiseConv2D).
        const s0 = t.shape[0] ?? 1;
        const perChanCount = scales.length;
        if (s0 === perChanCount) {
          const stride = i8.length / perChanCount;
          for (let c = 0; c < perChanCount; c += 1) {
            const sc = scales[c];
            const zp = zeroPoints[c] ?? 0;
            const base = c * stride;
            for (let k = 0; k < stride; k += 1) out[base + k] = (i8[base + k] - zp) * sc;
          }
        } else {
          for (let i = 0; i < i8.length; i += 1) {
            const c = i % perChanCount;
            out[i] = (i8[i] - (zeroPoints[c] ?? 0)) * scales[c];
          }
        }
      }
      f32Slots.set(idx, out);
      return out;
    }
    throw new Error(`Missing float32 tensor ${idx}`);
  };

  const getI8 = (idx: number): Int8Array => {
    const existing = i8Slots.get(idx);
    if (existing) return existing;
    const t = graph.tensors[idx];
    if (t.type === 9 && t.data.byteLength > 0) {
      const view = asInt8(t.data);
      i8Slots.set(idx, view);
      return view;
    }
    throw new Error(`Missing int8 tensor ${idx}`);
  };

  const getI32 = (idx: number): Int32Array => {
    const existing = i32Slots.get(idx);
    if (existing) return existing;
    const t = graph.tensors[idx];
    if (t.type === 2 && t.data.byteLength > 0) {
      const view = asInt32(t.data);
      i32Slots.set(idx, view);
      return view;
    }
    throw new Error(`Missing int32 tensor ${idx}`);
  };

  const inputCopy = new Float32Array(15600);
  inputCopy.set(waveformPatch.subarray(0, 15600));
  f32Slots.set(graph.inputTensorIndex, inputCopy);
  return { f32Slots, i8Slots, i32Slots, getF32, getI8, getI32 };
}

function executeYamnetOp(
  graph: YamnetTfliteGraph,
  op: ParsedOp,
  ctx: YamnetRunContext,
): void {
  const { f32Slots, i8Slots, getF32, getI8, getI32 } = ctx;
  const code = op.builtinCode;
  const in0 = op.inputs[0];
  const out0 = op.outputs[0];

  if (code === 45 || code === 22 || code === 49) {
    // STRIDED_SLICE (full pass-through in yamnet), RESHAPE, SPLIT(1)
    const t = graph.tensors[in0];
    if (t.type === 9) {
      i8Slots.set(out0, getI8(in0));
    } else if (t.type === 8) {
      f32Slots.set(out0, getF32(in0));
    } else {
      // Note: SPLIT in op 15 has input 0 = split_dim, input 1 = tensor!
      const srcIdx = code === 49 ? op.inputs[1] : in0;
      const srcT = graph.tensors[srcIdx];
      if (srcT.type === 9) i8Slots.set(out0, getI8(srcIdx));
      else f32Slots.set(out0, getF32(srcIdx));
    }
    return;
  }

  if (code === 36) {
    // GATHER: [195, 80] indexed by [96, 5] -> [96, 5, 80]
    const params = getF32(in0);
    const indices = getI32(op.inputs[1]);
    const rowSize = graph.tensors[in0].shape[1] ?? 80;
    const out = new Float32Array(indices.length * rowSize);
    for (let i = 0; i < indices.length; i += 1) {
      const srcOff = indices[i] * rowSize;
      out.set(params.subarray(srcOff, srcOff + rowSize), i * rowSize);
    }
    f32Slots.set(out0, out);
    return;
  }

  if (code === 18) {
    // MUL: [96, 400] * [400]
    const a = getF32(in0);
    const b = getF32(op.inputs[1]);
    const out = new Float32Array(a.length);
    const bLen = b.length;
    for (let i = 0; i < a.length; i += 1) {
      out[i] = a[i] * b[i % bLen];
    }
    f32Slots.set(out0, out);
    return;
  }

  if (code === 34) {
    // PAD: [96, 400] -> [96, 512]
    const a = getF32(in0);
    const inShape = graph.tensors[in0].shape;
    const outShape = graph.tensors[out0].shape;
    const rows = inShape[0];
    const inCols = inShape[1];
    const outCols = outShape[1];
    const paddings = getI32(op.inputs[1]);
    const padLeft = paddings[2] ?? 0;
    const out = new Float32Array(rows * outCols);
    for (let r = 0; r < rows; r += 1) {
      out.set(a.subarray(r * inCols, (r + 1) * inCols), r * outCols + padLeft);
    }
    f32Slots.set(out0, out);
    return;
  }

  if (code === 131) {
    // RFFT2D: [96, 1, 512] -> complex64 [96, 1, 257] stored interleaved as Float32Array
    const a = getF32(in0);
    const fftLen = 512;
    const frames = a.length / fftLen;
    const bins = fftLen / 2 + 1;
    const out = new Float32Array(frames * bins * 2);
    const real = new Float32Array(fftLen);
    const imag = new Float32Array(fftLen);
    for (let f = 0; f < frames; f += 1) {
      real.set(a.subarray(f * fftLen, (f + 1) * fftLen));
      imag.fill(0);
      fftRadix2(real, imag);
      const base = f * bins * 2;
      for (let k = 0; k < bins; k += 1) {
        out[base + k * 2] = real[k];
        out[base + k * 2 + 1] = imag[k];
      }
    }
    f32Slots.set(out0, out);
    return;
  }

  if (code === 135) {
    // COMPLEX_ABS: interleaved complex [96, 257] -> float32 [96, 257]
    const c = getF32(in0);
    const count = c.length >> 1;
    const out = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const re = c[i * 2];
      const im = c[i * 2 + 1];
      out[i] = Math.sqrt(re * re + im * im);
    }
    f32Slots.set(out0, out);
    return;
  }

  if (code === 73) {
    // LOG
    const a = getF32(in0);
    const out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 1) {
      out[i] = Math.log(Math.max(1e-12, a[i]));
    }
    f32Slots.set(out0, out);
    return;
  }

  if (code === 114) {
    // QUANTIZE: float32 -> int8
    const a = getF32(in0);
    const qt = graph.tensors[out0].quant;
    const scale = qt.scales[0] ?? 1;
    const zp = qt.zeroPoints[0] ?? 0;
    const out = new Int8Array(a.length);
    for (let i = 0; i < a.length; i += 1) {
      const q = Math.round(a[i] / scale) + zp;
      out[i] = q < -128 ? -128 : q > 127 ? 127 : q;
    }
    i8Slots.set(out0, out);
    return;
  }

  if (code === 9) {
    // FULLY_CONNECTED (float32 frontend mel matmul OR int8 classifier)
    const outShape = graph.tensors[out0].shape;
    const outFeatures = outShape[outShape.length - 1];
    const inT = graph.tensors[in0];
    if (inT.type === 0) {
      const a = getF32(in0);
      const w = getF32(op.inputs[1]);
      const b = getF32(op.inputs[2]);
      const inFeatures = graph.tensors[op.inputs[1]].shape[1];
      const batch = a.length / inFeatures;
      const out = new Float32Array(batch * outFeatures);
      for (let r = 0; r < batch; r += 1) {
        const aOff = r * inFeatures;
        const oOff = r * outFeatures;
        for (let o = 0; o < outFeatures; o += 1) {
          const wOff = o * inFeatures;
          let sum = b[o] ?? 0;
          for (let k = 0; k < inFeatures; k += 1) {
            sum += a[aOff + k] * w[wOff + k];
          }
          out[oOff + o] = sum;
        }
      }
      f32Slots.set(out0, out);
    } else {
      const a = getI8(in0);
      const w = getI8(op.inputs[1]);
      const b = getI32(op.inputs[2]);
      const inQ = inT.quant;
      const wQ = graph.tensors[op.inputs[1]].quant;
      const outQ = graph.tensors[out0].quant;
      const inScale = inQ.scales[0] ?? 1;
      const inZp = inQ.zeroPoints[0] ?? 0;
      const outScale = outQ.scales[0] ?? 1;
      const outZp = outQ.zeroPoints[0] ?? 0;
      const inFeatures = graph.tensors[op.inputs[1]].shape[1];
      const out = new Int8Array(outFeatures);
      for (let o = 0; o < outFeatures; o += 1) {
        const wScale = wQ.scales[o] ?? wQ.scales[0] ?? 1;
        const wZp = wQ.zeroPoints[o] ?? wQ.zeroPoints[0] ?? 0;
        const wOff = o * inFeatures;
        let acc = b[o] ?? 0;
        for (let k = 0; k < inFeatures; k += 1) {
          acc += (a[k] - inZp) * (w[wOff + k] - wZp);
        }
        const realVal = acc * inScale * wScale;
        const q = Math.round(realVal / outScale) + outZp;
        out[o] = q < -128 ? -128 : q > 127 ? 127 : q;
      }
      i8Slots.set(out0, out);
    }
    return;
  }

  if (code === 3) {
    // CONV_2D (int8 quantized, NHWC input, OHWI weights)
    const input = getI8(in0);
    const filter = getI8(op.inputs[1]);
    const bias = getI32(op.inputs[2]);
    const inShape = graph.tensors[in0].shape;
    const fShape = graph.tensors[op.inputs[1]].shape;
    const outShape = graph.tensors[out0].shape;

    const inH = inShape[1];
    const inW = inShape[2];
    const inC = inShape[3];
    const outC = fShape[0];
    const kH = fShape[1];
    const kW = fShape[2];
    const outH = outShape[1];
    const outW = outShape[2];

    const inScale = graph.tensors[in0].quant.scales[0] ?? 1;
    const inZp = graph.tensors[in0].quant.zeroPoints[0] ?? 0;
    const wQ = graph.tensors[op.inputs[1]].quant;
    const outScale = graph.tensors[out0].quant.scales[0] ?? 1;
    const outZp = graph.tensors[out0].quant.zeroPoints[0] ?? 0;

    const padTop = op.padding === 0
      ? Math.max(0, Math.floor(((outH - 1) * op.strideH + kH - inH) / 2))
      : 0;
    const padLeft = op.padding === 0
      ? Math.max(0, Math.floor(((outW - 1) * op.strideW + kW - inW) / 2))
      : 0;

    const out = new Int8Array(outH * outW * outC);
    const filterStrideO = kH * kW * inC;

    if (kH === 1 && kW === 1) {
      for (let oy = 0; oy < outH; oy += 1) {
        const iy = oy * op.strideH - padTop;
        for (let ox = 0; ox < outW; ox += 1) {
          const ix = ox * op.strideW - padLeft;
          const inBase = (iy * inW + ix) * inC;
          const outBase = (oy * outW + ox) * outC;
          const inBounds = iy >= 0 && iy < inH && ix >= 0 && ix < inW;
          for (let oc = 0; oc < outC; oc += 1) {
            const wScale = wQ.scales[oc] ?? wQ.scales[0] ?? 1;
            const wZp = wQ.zeroPoints[oc] ?? wQ.zeroPoints[0] ?? 0;
            const fBase = oc * inC;
            let acc = bias[oc] ?? 0;
            if (inBounds) {
              for (let ic = 0; ic < inC; ic += 1) {
                acc += (input[inBase + ic] - inZp) * (filter[fBase + ic] - wZp);
              }
            }
            const realVal = applyFusedActivationFloat(acc * inScale * wScale, op.activation);
            const q = Math.round(realVal / outScale) + outZp;
            out[outBase + oc] = q < -128 ? -128 : q > 127 ? 127 : q;
          }
        }
      }
    } else {
      for (let oy = 0; oy < outH; oy += 1) {
        for (let ox = 0; ox < outW; ox += 1) {
          const outBase = (oy * outW + ox) * outC;
          for (let oc = 0; oc < outC; oc += 1) {
            const wScale = wQ.scales[oc] ?? wQ.scales[0] ?? 1;
            const wZp = wQ.zeroPoints[oc] ?? wQ.zeroPoints[0] ?? 0;
            const fBase = oc * filterStrideO;
            let acc = bias[oc] ?? 0;
            for (let ky = 0; ky < kH; ky += 1) {
              const iy = oy * op.strideH + ky - padTop;
              if (iy < 0 || iy >= inH) continue;
              for (let kx = 0; kx < kW; kx += 1) {
                const ix = ox * op.strideW + kx - padLeft;
                if (ix < 0 || ix >= inW) continue;
                const inBase = (iy * inW + ix) * inC;
                const kBase = fBase + (ky * kW + kx) * inC;
                for (let ic = 0; ic < inC; ic += 1) {
                  acc += (input[inBase + ic] - inZp) * (filter[kBase + ic] - wZp);
                }
              }
            }
            const realVal = applyFusedActivationFloat(acc * inScale * wScale, op.activation);
            const q = Math.round(realVal / outScale) + outZp;
            out[outBase + oc] = q < -128 ? -128 : q > 127 ? 127 : q;
          }
        }
      }
    }
    i8Slots.set(out0, out);
    return;
  }

  if (code === 4) {
    // DEPTHWISE_CONV_2D (int8 quantized, NHWC input, [1, kH, kW, C] weights)
    const input = getI8(in0);
    const filter = getI8(op.inputs[1]);
    const bias = getI32(op.inputs[2]);
    const inShape = graph.tensors[in0].shape;
    const fShape = graph.tensors[op.inputs[1]].shape;
    const outShape = graph.tensors[out0].shape;

    const inH = inShape[1];
    const inW = inShape[2];
    const channels = inShape[3];
    const kH = fShape[1];
    const kW = fShape[2];
    const outH = outShape[1];
    const outW = outShape[2];

    const inScale = graph.tensors[in0].quant.scales[0] ?? 1;
    const inZp = graph.tensors[in0].quant.zeroPoints[0] ?? 0;
    const wQ = graph.tensors[op.inputs[1]].quant;
    const outScale = graph.tensors[out0].quant.scales[0] ?? 1;
    const outZp = graph.tensors[out0].quant.zeroPoints[0] ?? 0;

    const padTop = op.padding === 0
      ? Math.max(0, Math.floor(((outH - 1) * op.strideH + kH - inH) / 2))
      : 0;
    const padLeft = op.padding === 0
      ? Math.max(0, Math.floor(((outW - 1) * op.strideW + kW - inW) / 2))
      : 0;

    const out = new Int8Array(outH * outW * channels);
    for (let oy = 0; oy < outH; oy += 1) {
      for (let ox = 0; ox < outW; ox += 1) {
        const outBase = (oy * outW + ox) * channels;
        for (let c = 0; c < channels; c += 1) {
          const wScale = wQ.scales[c] ?? wQ.scales[0] ?? 1;
          const wZp = wQ.zeroPoints[c] ?? wQ.zeroPoints[0] ?? 0;
          let acc = bias[c] ?? 0;
          for (let ky = 0; ky < kH; ky += 1) {
            const iy = oy * op.strideH + ky - padTop;
            if (iy < 0 || iy >= inH) continue;
            for (let kx = 0; kx < kW; kx += 1) {
              const ix = ox * op.strideW + kx - padLeft;
              if (ix < 0 || ix >= inW) continue;
              const inIdx = (iy * inW + ix) * channels + c;
              const fIdx = (ky * kW + kx) * channels + c;
              acc += (input[inIdx] - inZp) * (filter[fIdx] - wZp);
            }
          }
          const realVal = applyFusedActivationFloat(acc * inScale * wScale, op.activation);
          const q = Math.round(realVal / outScale) + outZp;
          out[outBase + c] = q < -128 ? -128 : q > 127 ? 127 : q;
        }
      }
    }
    i8Slots.set(out0, out);
    return;
  }

  if (code === 40) {
    // MEAN over [1, 2] of [1, H, W, C] -> [1, 1, 1, C]
    const input = getI8(in0);
    const inShape = graph.tensors[in0].shape;
    const spatial = (inShape[1] ?? 1) * (inShape[2] ?? 1);
    const channels = inShape[3] ?? 1024;
    const inScale = graph.tensors[in0].quant.scales[0] ?? 1;
    const inZp = graph.tensors[in0].quant.zeroPoints[0] ?? 0;
    const outScale = graph.tensors[out0].quant.scales[0] ?? 1;
    const outZp = graph.tensors[out0].quant.zeroPoints[0] ?? 0;
    const out = new Int8Array(channels);
    const outFloat = new Float32Array(channels);

    for (let c = 0; c < channels; c += 1) {
      let sum = 0;
      for (let s = 0; s < spatial; s += 1) {
        sum += input[s * channels + c] - inZp;
      }
      const realVal = (sum / spatial) * inScale;
      outFloat[c] = realVal;
      const q = Math.round(realVal / outScale) + outZp;
      out[c] = q < -128 ? -128 : q > 127 ? 127 : q;
    }
    i8Slots.set(out0, out);
    f32Slots.set(out0, outFloat);
    return;
  }

  if (code === 14) {
    // LOGISTIC (sigmoid) in int8
    const input = getI8(in0);
    const inScale = graph.tensors[in0].quant.scales[0] ?? 1;
    const inZp = graph.tensors[in0].quant.zeroPoints[0] ?? 0;
    const outScale = graph.tensors[out0].quant.scales[0] ?? 1 / 256;
    const outZp = graph.tensors[out0].quant.zeroPoints[0] ?? -128;
    const out = new Int8Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const x = (input[i] - inZp) * inScale;
      const sig = 1 / (1 + Math.exp(-x));
      const q = Math.round(sig / outScale) + outZp;
      out[i] = q < -128 ? -128 : q > 127 ? 127 : q;
    }
    i8Slots.set(out0, out);
    return;
  }

  if (code === 6) {
    // DEQUANTIZE: int8 -> float32
    const input = getI8(in0);
    const inScale = graph.tensors[in0].quant.scales[0] ?? 1;
    const inZp = graph.tensors[in0].quant.zeroPoints[0] ?? 0;
    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      out[i] = (input[i] - inZp) * inScale;
    }
    f32Slots.set(out0, out);
    return;
  }

  throw new Error(`Unsupported TFLite operator code ${code} in Web YAMNet runner.`);
}

function finalizeYamnetRunState(
  graph: YamnetTfliteGraph,
  ctx: YamnetRunContext,
): { scores: Float32Array; embedding?: Float32Array } {
  const scores = ctx.f32Slots.get(graph.outputTensorIndex);
  if (!scores) {
    throw new Error('Web YAMNet runner produced no output scores.');
  }
  const embedding =
    graph.embeddingTensorIndex >= 0
      ? ctx.f32Slots.get(graph.embeddingTensorIndex)
      : undefined;
  return { scores, embedding };
}
