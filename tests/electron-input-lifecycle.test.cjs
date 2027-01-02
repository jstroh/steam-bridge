const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const { createElectronNativeInputForwarder, createElectronSteamInputService } = require("../packages/steam-bridge/dist/electron.js");
const { configureSteamElectron } = require("../packages/steam-bridge/dist/electron-app.js");

const nativeEdge = {
  capturedAtMs: 1, message: 0, wparam: 0x57, lparam: 0, shift: false, control: false,
  alt: false, clientWidth: 800, clientHeight: 600, x: 300, y: 200
};

test("native input marks repeated key downs only on the dispatched Electron event", () => {
  const sent = [];
  const observed = [];
  const input = createElectronNativeInputForwarder({
    isDestroyed: () => false,
    focus() {},
    sendInputEvent(event) { sent.push(event); }
  }, {
    getContentSize: () => [800, 600],
    onBeforeDispatch(_event, modifiers) { observed.push(modifiers); }
  });
  const forward = (kind, wparam, lparam) => {
    assert.equal(input.forward({ ...nativeEdge, kind, wparam, lparam, shift: true, control: true }), true);
  };
  input.setActive(true);
  forward("keyDown", 0x70, 1);
  forward("keyDown", 0x70, 0x40000000);
  forward("keyDown", 0x70, 0x40000001);
  forward("keyUp", 0x70, 0xc0000001);
  forward("keyDown", 0x61, 1);
  forward("keyDown", 0x61, 0x40000001);
  const held = ["shift", "control"];
  assert.deepEqual(input.getDiagnostics().modifiers, held);
  assert.equal(input.getDiagnostics().heldKeyCount, 1);
  assert.deepEqual(observed, Array(6).fill(held));
  input.release();
  input.release();
  assert.deepEqual(sent.map(e => [e.type, e.keyCode, e.modifiers, e.isAutoRepeat]), [
    ["keyDown", "F1", held, false],
    ["keyDown", "F1", [...held, "isautorepeat"], true],
    ["keyDown", "F1", [...held, "isautorepeat"], true],
    ["keyUp", "F1", held, false],
    ["keyDown", "num1", [...held, "iskeypad"], false],
    ["keyDown", "num1", [...held, "iskeypad", "isautorepeat"], true],
    ["keyUp", "num1", [], undefined]
  ]);
  assert.equal(input.getDiagnostics().heldKeyCount, 0);
});

test("X11 focus reconciliation clears shortcut state without releasing a renderer key twice", () => {
  const sent = [];
  const observed = [];
  const input = createElectronNativeInputForwarder({
    isDestroyed: () => false,
    focus() {},
    sendInputEvent(event) { sent.push([event.type, event.keyCode]); }
  }, {
    getContentSize: () => [800, 600],
    onBeforeDispatch(event) { observed.push([event.kind, event.message]); }
  });
  const forward = (kind, message) => {
    assert.equal(input.forward({ ...nativeEdge, kind, message, wparam: 0x78 }), true);
  };
  forward("focus", 9);
  forward("keyDown", 2);
  forward("blur", 10);
  forward("focus", 9);
  forward("keyUp", 11);
  forward("keyDown", 2);
  forward("keyUp", 3);
  assert.deepEqual(observed, [["keyDown", 2], ["keyUp", 11], ["keyDown", 2], ["keyUp", 3]]);
  assert.deepEqual(sent, [["keyDown", "F9"], ["keyUp", "F9"], ["keyDown", "F9"], ["keyUp", "F9"]]);
  forward("keyDown", 2);
  forward("keyUp", 11);
  forward("keyUp", 3);
  assert.deepEqual(sent.slice(4), [["keyDown", "F9"], ["keyUp", "F9"], ["keyUp", "F9"]]);
  assert.equal(input.getDiagnostics().heldKeyCount, 0);
  assert.equal(input.getDiagnostics().rejectedEventCount, 0);
});

test("X11 key snapshots preserve Super across focus without injecting another press", () => {
  const sent = [];
  const observed = [];
  const input = createElectronNativeInputForwarder({
    isDestroyed: () => false,
    focus() {},
    sendInputEvent(event) { sent.push(event); }
  }, {
    getContentSize: () => [800, 600],
    onBeforeDispatch(event, modifiers) {
      if (event.wparam === 0x7a && event.kind === "keyDown") observed.push(modifiers.includes("meta"));
    }
  });
  const forward = (kind, wparam, meta) => {
    assert.equal(input.forward({ ...nativeEdge, kind, wparam, control: true, shift: true,
      ...(meta === undefined ? {} : { meta }) }), true);
  };
  forward("focus", 0);
  forward("keyDown", 0x5b);
  forward("keyDown", 0x7a);
  forward("blur", 0);
  forward("focus", 0);
  forward("keyDown", 0x7a, true);
  forward("keyUp", 0x7a, true);
  forward("keyDown", 0x7a, false);
  forward("keyUp", 0x7a, false);
  forward("keyDown", 0x5c);
  forward("keyUp", 0x5c);
  forward("keyDown", 0x7a);
  assert.deepEqual(observed, [true, true, false, false]);
  const presses = sent.filter(e => e.type === "keyDown");
  assert.deepEqual(presses.map(e => e.keyCode), ["Super", "F11", "F11", "F11", "Super", "F11"]);
  assert.deepEqual(presses.map(e => e.modifiers.includes("meta")), [true, true, true, false, true, false]);
  input.release();
});

test("X11 pointer snapshots refresh Alt and Super when their key edges belonged to another window", () => {
  const sent = [];
  const input = createElectronNativeInputForwarder({
    isDestroyed: () => false,
    focus() {},
    sendInputEvent(event) { sent.push(event); }
  }, { getContentSize: () => [800, 600] });
  const forward = (kind, props = {}) => {
    assert.equal(input.forward({ ...nativeEdge, kind, wparam: 0, ...props }), true);
  };
  forward("focus");
  forward("keyDown", { wparam: 0x41, alt: true, meta: true });
  forward("mouseMove", { meta: false });
  assert.deepEqual(sent.at(-1).modifiers, []);
  forward("mouseMove", { alt: true, meta: true });
  assert.deepEqual(sent.at(-1).modifiers, ["alt", "meta"]);
  forward("mouseMove");
  assert.deepEqual(sent.at(-1).modifiers, ["alt", "meta"]);
  forward("leftMouseDown", { wparam: 1, meta: false });
  assert.equal(sent.at(-1).type, "mouseDown");
  assert.equal(sent.at(-1).button, "left");
  assert.deepEqual(sent.at(-1).modifiers, []);
  input.release();
});

test("X11 recovery cannot override an activation veto or revive a destroyed renderer", () => {
  for (const consumed of [false, true]) {
    const sent = [];
    const cleanup = [];
    let attempts = 0;
    let destroyed = false;
    const input = createElectronNativeInputForwarder({
      isDestroyed: () => destroyed,
      focus() { assert.fail("recovery cannot focus the renderer"); },
      sendInputEvent(event) { sent.push(event.type); }
    }, {
      getContentSize: () => [800, 600],
      onFocusChanged(active) {
        if (active && ++attempts === 1) input.setActive(false);
      },
      onBeforeDispatch(event) {
        if (event.message !== 11) return false;
        cleanup.push(event.wparam);
        return consumed;
      }
    });
    const forward = (kind, message, wparam = 0x78) => input.forward({ ...nativeEdge, kind, message, wparam });
    input.setActive(true);
    forward("keyDown", 2);
    forward("blur", 10);
    forward("focus", 9);
    assert.equal(forward("keyUp", 11), true);
    assert.equal(forward("keyUp", 11, 0xa0), true);
    assert.equal(attempts, 1);
    assert.deepEqual(cleanup, [0x78, 0xa0]);
    assert.deepEqual(sent, ["keyDown", "keyUp"]);
    assert.equal(input.getDiagnostics().active, false);
    destroyed = true;
    assert.equal(forward("keyUp", 11, 0xa2), false);
    assert.deepEqual(cleanup, [0x78, 0xa0]);
    assert.equal(attempts, 1);
  }
});

function nativeForwarder(interrupt) {
  const sent = [];
  let focusCount = 0;
  let destroyed = false;
  const call = (stage) => interrupt?.(stage, input, () => { destroyed = true; });
  const input = createElectronNativeInputForwarder({
    isDestroyed: () => destroyed,
    focus() { focusCount++; call("focus"); },
    sendInputEvent(event) { sent.push(event.type); call(event.type); },
    send(_channel, event) { sent.push(event.type); call(event.type); }
  }, {
    onFocusChanged(focused) { if (focused) call("activation"); },
    onBeforeDispatch() { call("dispatch"); return false; },
    onPointerMove() { call("move"); },
    getContentSize() { call("size"); return [800, 600]; }
  });
  return {
    input, sent, focusCount: () => focusCount,
    forward: (kind, properties) => input.forward({ ...nativeEdge, kind, ...properties })
  };
}

test("native input honors a focus veto before focusing or forwarding an edge", () => {
  for (const kind of ["focus", "keyDown", "char", "leftMouseDown", "backMouseDown"]) {
    let blocked = true;
    const f = nativeForwarder((stage, input) => {
      if (stage === "activation" && blocked) input.setActive(false);
    });
    f.forward(kind, { shift: true });
    assert.equal(f.focusCount(), 0, kind);
    assert.deepEqual(f.sent, [], kind);
    const state = f.input.getDiagnostics();
    assert.equal(state.active, false, kind);
    assert.equal(state.heldKeyCount + state.heldMouseButtonCount, 0, kind);
    assert.deepEqual(state.modifiers, [], kind);
    blocked = false;
    assert.equal(f.forward("keyDown"), true, kind);
    f.input.release();
    assert.deepEqual(f.sent, ["keyDown", "keyUp"], kind);
    assert.equal(f.focusCount(), 1, kind);
  }
});

test("native input does not cross a release and immediate reactivation inside host callbacks", () => {
  for (const [stage, kind] of [["focus", "keyDown"], ["dispatch", "keyDown"], ["dispatch", "char"],
    ["size", "leftMouseDown"], ["size", "backMouseDown"], ["move", "mouseMove"]]) {
    const f = nativeForwarder((current, input) => {
      if (stage !== current) return;
      input.setActive(false);
      input.setActive(true);
    });
    if (kind === "mouseMove") f.input.setActive(true);
    assert.equal(f.forward(kind), false, stage + kind);
    assert.deepEqual(f.sent, [], stage + kind);
    const state = f.input.getDiagnostics();
    assert.equal(state.active, true);
    assert.equal(state.heldKeyCount + state.heldMouseButtonCount, 0);
    assert.equal(state.rejectedEventCount, 1);
  }
});

test("native input rejects renderer loss during dispatch without retaining held state", () => {
  for (const kind of ["keyDown", "leftMouseDown", "forwardMouseDown"]) {
    const f = nativeForwarder((stage, _input, destroy) => { if (stage === "dispatch") destroy(); });
    assert.equal(f.forward(kind, { shift: true }), false);
    const state = f.input.getDiagnostics();
    assert.deepEqual(f.sent, []);
    assert.equal(state.heldKeyCount + state.heldMouseButtonCount, 0);
    assert.deepEqual(state.modifiers, []);
    assert.equal(state.active, false);
  }
});

test("native pointer capture loss cancels only the interrupted pointer and releases buttons once", () => {
  let interrupt = false;
  let nestedRelease = false;
  const f = nativeForwarder((stage, input) => {
    if (stage === "size" && interrupt) input.forward({ ...nativeEdge, kind: "captureLost" });
    if (stage === "mouseUp" && !nestedRelease) {
      nestedRelease = true;
      input.forward({ ...nativeEdge, kind: "captureLost" });
    }
  });
  f.forward("keyDown");
  f.forward("leftMouseDown");
  f.forward("backMouseDown");
  interrupt = true;
  assert.equal(f.forward("rightMouseDown"), false);
  assert.equal(f.input.getDiagnostics().heldKeyCount, 1);
  assert.equal(f.input.getDiagnostics().heldMouseButtonCount, 0);
  assert.deepEqual(f.sent, ["keyDown", "mouseDown", "pointer-down", "mouseUp", "pointer-up"]);
  interrupt = false;
  assert.equal(f.forward("rightMouseDown"), true);
  f.forward("close");
  assert.equal(f.input.getDiagnostics().active, false);
  assert.deepEqual(f.sent.slice(-3), ["mouseDown", "mouseUp", "keyUp"]);
});

function fixture(serviceOptions = {}, managed = false) {
  const windowListeners = new Map();
  const documentListeners = new Map();
  const ipcListeners = new Map();
  const mainListeners = new Map();
  const queue = [];
  const requests = [];
  const bootstraps = [];
  let focused = true;
  let visibility = "visible";
  let held = false;
  let active = true;
  let epoch = "1";
  let sequence = 0n;
  let bridge;
  const add = map => (name, listener) => { const list = map.get(name) ?? []; list.push(listener); map.set(name, list); };
  const dispatch = (map, name) => { for (const callback of map.get(name) ?? []) callback({}); };
  const port = { start() {}, close() {}, postMessage(message) { mainListeners.get("message")({ data: message }); } };
  const mainPort = { start() {}, close() {}, on(name, listener) { mainListeners.set(name, listener); },
    off(name) { mainListeners.delete(name); }, postMessage(message) { queue.push(message); } };
  const ipcMain = { on(name, listener) { ipcListeners.set(`main:${name}`, listener); }, off(name) { ipcListeners.delete(`main:${name}`); } };
  const contents = { isDestroyed: () => false, on() {}, off() {},
    postMessage(_name, bootstrap) { bootstraps.push(bootstrap); ipcListeners.get("steam-bridge:steam-input")({ ports: [port] }, bootstrap); },
    send(name, ...args) { ipcListeners.get(name)?.({}, ...args); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../packages/steam-bridge/templates/electron-input-preload.cjs"), "utf8"), {
    process: { isMainFrame: true }, performance: { now: () => 100 },
    window: { addEventListener: add(windowListeners) },
    document: { get visibilityState() { return visibility; }, hasFocus: () => focused, addEventListener: add(documentListeners) },
    navigator: { getGamepads: () => [] },
    require(name) {
      assert.equal(name, "electron");
      return { contextBridge: { exposeInMainWorld(name, value) { if (name === "steamBridge") bridge = value; } },
        ipcRenderer: { on(name, listener) { ipcListeners.set(name, listener); },
          send(name, requestId) { requests.push(requestId); ipcListeners.get(`main:${name}`)({ sender: contents }, requestId); } } };
    },
  });
  const inputSession = { update() {
    return { sequence: ++sequence, inputEpoch: epoch, controllers: [{ handle: 42n, digital: { south: { active: true, isDown: held } } }],
      primaryController: null, mergedController: null };
  } };
  const options = { isActive: () => active, createMessageChannel: () => ({ port1: {}, port2: mainPort }), ...serviceOptions };
  let service;
  if (managed) {
    const integration = configureSteamElectron({ presentation: { profile: "off" } });
    const connection = integration.connectActionInput(inputSession, ipcMain, contents, options);
    service = { attach: connection.reconnect, update: connection.read, close() { connection.close(); integration.close(); } };
  } else service = createElectronSteamInputService(inputSession, ipcMain, contents, options);
  service.attach();
  return { read: () => bridge.input.gamepads.read(), requests, queue, service, bootstraps,
    deliver() { port.onmessage({ data: queue.shift() }); },
    blur() { focused = false; dispatch(windowListeners, "blur"); },
    focus() { focused = true; dispatch(windowListeners, "focus"); },
    hide() { visibility = "hidden"; dispatch(documentListeners, "visibilitychange"); },
    held() { held = true; },
    inactive() { active = false; },
    producerContext(value) { epoch = value; },
    context(value) { epoch = value; ipcListeners.get("steam-bridge:input-context")({}, { epoch, active: true }); },
    complete(requestId) { ipcListeners.get("steam-bridge:steam-input-complete")({}, false, requestId); } };
}

test("one delayed pre-blur frame cannot populate the cache or retire a newer request", () => {
  const f = fixture({ requestCorrelation: true });
  try {
    f.read(); f.deliver();
    assert.equal(f.read().steamActions.sequence, "1");
    const oldRequest = f.requests.at(-1);
    f.blur(); f.held(); f.focus();
    assert.equal(f.read().steamActions, null);
    const currentRequest = f.requests.at(-1);
    assert.notEqual(currentRequest, oldRequest);
    f.deliver();
    assert.equal(f.read().steamActions, null);
    assert.equal(f.requests.at(-1), currentRequest);
    f.complete(oldRequest); f.read();
    assert.equal(f.requests.at(-1), currentRequest);
    f.deliver();
    assert.equal(f.read().steamActions.controllers[0].digital.south.isDown, true);
  } finally { f.service.close(); }
});

test("producer input-context epochs reject in-flight samples across native focus or ownership changes", () => {
  const f = fixture({ requestCorrelation: true });
  try {
    f.context("1"); f.read();
    f.context("2"); f.read();
    f.deliver();
    assert.equal(f.read().steamActions, null);
    f.deliver();
    assert.equal(f.read().steamActions.inputEpoch, "2");
    f.hide();
    assert.equal(f.read().steamActions, null);
  } finally { f.service.close(); }
});

test("a matched inactive poll releases cached held actions without a consumer-specific context channel", () => {
  const f = fixture({ requestCorrelation: true });
  try {
    f.held(); f.read(); f.deliver();
    assert.equal(f.read().steamActions.controllers[0].digital.south.isDown, true);
    f.deliver();
    f.inactive();
    assert.equal(f.read().steamActions, null);
  } finally { f.service.close(); }
});

test("a matched new-epoch frame clears held cache before delayed context IPC arrives", () => {
  const f = fixture({ requestCorrelation: true });
  try {
    f.context("1"); f.held(); f.read(); f.deliver();
    assert.equal(f.read().steamActions.controllers[0].digital.south.isDown, true);
    f.deliver();
    f.producerContext("2"); f.read(); f.deliver();
    assert.equal(f.read().steamActions, null);
    const priorRequest = f.requests.at(-1);
    f.context("2"); f.read();
    const currentRequest = f.requests.at(-1);
    assert.notEqual(currentRequest, priorRequest);
    f.deliver();
    assert.equal(f.read().steamActions, null);
    assert.equal(f.requests.at(-1), currentRequest);
    f.deliver();
    assert.equal(f.read().steamActions.inputEpoch, "2");
  } finally { f.service.close(); }
});

for (const [name, options] of [["default", {}], ["explicit false", { requestCorrelation: false }]]) {
  test(`advanced ${name} mode preserves manual-scheduler frames in the actual input preload`, () => {
    const f = fixture(options);
    try {
      assert.equal(f.bootstraps.at(-1).requestCorrelationVersion, undefined);
      const frame = f.service.update();
      f.deliver();
      assert.equal(f.read().steamActions.sequence, String(frame.sequence));
      assert.equal(f.requests.at(-1), undefined);
    } finally { f.service.close(); }
  });
}

test("managed action input enables strict request correlation by default", () => {
  const f = fixture({}, true);
  try {
    assert.equal(f.bootstraps.at(-1).requestCorrelationVersion, 1);
    f.read(); f.deliver();
    assert.equal(f.read().steamActions.sequence, "1");
    const oldRequest = f.requests.at(-1);
    f.blur(); f.held(); f.focus();
    assert.equal(f.read().steamActions, null);
    assert.notEqual(f.requests.at(-1), oldRequest);
    f.deliver();
    assert.equal(f.read().steamActions, null);
    f.deliver();
    assert.equal(f.read().steamActions.controllers[0].digital.south.isDown, true);
  } finally { f.service.close(); }
});

test("managed explicit false honors compatibility-mode manual scheduling", () => {
  const f = fixture({ requestCorrelation: false }, true);
  try {
    assert.equal(f.bootstraps.at(-1).requestCorrelationVersion, undefined);
    const frame = f.service.update();
    f.deliver();
    assert.equal(f.read().steamActions.sequence, String(frame.sequence));
  } finally { f.service.close(); }
});
