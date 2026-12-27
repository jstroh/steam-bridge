use super::*;
use windows::Win32::Graphics::Direct3D11::{
    D3D11_CPU_ACCESS_READ, D3D11_MAPPED_SUBRESOURCE, D3D11_MAP_READ, D3D11_USAGE_STAGING,
};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::WindowsAndMessaging as wm;

unsafe extern "system" fn test_window_proc(
    hwnd: *mut c_void,
    message: u32,
    wparam: usize,
    lparam: isize,
) -> isize {
    wm::DefWindowProcW(hwnd, message, wparam, lparam)
}

pub(super) unsafe fn create_test_window(width: i32, height: i32) -> *mut c_void {
    let class_name: Vec<u16> = "SteamBridgeD3d11TestWindow\0".encode_utf16().collect();
    let instance = GetModuleHandleW(std::ptr::null());
    let class = wm::WNDCLASSW {
        style: 0,
        lpfnWndProc: Some(test_window_proc),
        cbClsExtra: 0,
        cbWndExtra: 0,
        hInstance: instance,
        hIcon: std::ptr::null_mut(),
        hCursor: std::ptr::null_mut(),
        hbrBackground: std::ptr::null_mut(),
        lpszMenuName: std::ptr::null(),
        lpszClassName: class_name.as_ptr(),
    };
    wm::RegisterClassW(&class);
    let hwnd = wm::CreateWindowExW(
        0,
        class_name.as_ptr(),
        class_name.as_ptr(),
        wm::WS_OVERLAPPEDWINDOW | wm::WS_VISIBLE,
        40,
        40,
        width,
        height,
        std::ptr::null_mut(),
        std::ptr::null_mut(),
        instance,
        std::ptr::null(),
    );
    assert!(!hwnd.is_null(), "CreateWindowExW failed");
    pump_test_window_messages();
    hwnd
}

pub(super) unsafe fn pump_test_window_messages() {
    let mut message: wm::MSG = std::mem::zeroed();
    while wm::PeekMessageW(&mut message, std::ptr::null_mut(), 0, 0, wm::PM_REMOVE) != 0 {
        wm::TranslateMessage(&message);
        wm::DispatchMessageW(&message);
    }
}

pub(super) struct SharedProducerTexture {
    device: ID3D11Device,
    context: ID3D11DeviceContext,
    view: ID3D11RenderTargetView,
    _texture: ID3D11Texture2D,
    pub(super) handle: HANDLE,
}

impl SharedProducerTexture {
    pub(super) unsafe fn paint(&self, color: [f32; 4]) {
        self.context.ClearRenderTargetView(&self.view, &color);
        let mut query = None;
        self.device
            .CreateQuery(
                &D3D11_QUERY_DESC {
                    Query: D3D11_QUERY_EVENT,
                    MiscFlags: 0,
                },
                Some(&mut query),
            )
            .expect("producer event query");
        let query = query.expect("producer event query");
        self.context.End(&query);
        self.context.Flush();
        loop {
            let mut done = 0i32;
            let _ = self.context.GetData(
                &query,
                Some((&mut done as *mut i32).cast()),
                std::mem::size_of::<i32>() as u32,
                0,
            );
            if done != 0 {
                break;
            }
            std::thread::yield_now();
        }
    }
}

pub(super) unsafe fn read_presented_source_pixels(
    renderer: &WindowsD3d11Renderer,
    points: &[(u32, u32)],
) -> Vec<[u8; 4]> {
    let view = renderer.source_view.as_ref().expect("source view");
    let texture: ID3D11Texture2D = view
        .GetResource()
        .expect("source resource")
        .cast()
        .expect("texture");
    let mut desc = D3D11_TEXTURE2D_DESC::default();
    texture.GetDesc(&mut desc);
    let staging_desc = D3D11_TEXTURE2D_DESC {
        Usage: D3D11_USAGE_STAGING,
        BindFlags: 0,
        CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
        MiscFlags: 0,
        ..desc
    };
    let mut staging = None;
    renderer
        .device
        .CreateTexture2D(&staging_desc, None, Some(&mut staging))
        .expect("staging texture");
    let staging: ID3D11Texture2D = staging.expect("staging texture");
    renderer.context.CopyResource(&staging, &texture);
    let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
    renderer
        .context
        .Map(&staging, 0, D3D11_MAP_READ, 0, Some(&mut mapped))
        .expect("map staging");
    let pixels = points
        .iter()
        .map(|&(x, y)| {
            let offset = y as usize * mapped.RowPitch as usize + x as usize * 4;
            let bytes = std::slice::from_raw_parts((mapped.pData as *const u8).add(offset), 4);
            [bytes[0], bytes[1], bytes[2], bytes[3]]
        })
        .collect();
    renderer.context.Unmap(&staging, 0);
    pixels
}

impl Drop for SharedProducerTexture {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.handle);
        }
    }
}

pub(super) unsafe fn create_shared_producer_texture(
    renderer: &WindowsD3d11Renderer,
    width: u32,
    height: u32,
) -> SharedProducerTexture {
    let host_luid = renderer.host_adapter_luid.expect("renderer adapter LUID");
    let factory: IDXGIFactory4 =
        CreateDXGIFactory2(DXGI_CREATE_FACTORY_FLAGS(0)).expect("DXGI factory");
    let adapter: IDXGIAdapter = factory
        .EnumAdapterByLuid(host_luid)
        .expect("renderer adapter by LUID");
    let mut device = None;
    let mut context = None;
    D3D11CreateDevice(
        &adapter,
        D3D_DRIVER_TYPE_UNKNOWN,
        HMODULE::default(),
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        Some(&[D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0]),
        D3D11_SDK_VERSION,
        Some(&mut device),
        None,
        Some(&mut context),
    )
    .expect("producer D3D11CreateDevice");
    let device: ID3D11Device = device.expect("producer device");
    let context: ID3D11DeviceContext = context.expect("producer context");
    let desc = D3D11_TEXTURE2D_DESC {
        Width: width,
        Height: height,
        MipLevels: 1,
        ArraySize: 1,
        Format: DXGI_FORMAT_B8G8R8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC {
            Count: 1,
            Quality: 0,
        },
        Usage: D3D11_USAGE_DEFAULT,
        BindFlags: (D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET).0 as u32,
        CPUAccessFlags: 0,
        MiscFlags: (D3D11_RESOURCE_MISC_SHARED_NTHANDLE | D3D11_RESOURCE_MISC_SHARED).0 as u32,
    };
    let mut texture = None;
    device
        .CreateTexture2D(&desc, None, Some(&mut texture))
        .expect("producer texture");
    let texture: ID3D11Texture2D = texture.expect("producer texture");
    let handle = texture
        .cast::<IDXGIResource1>()
        .expect("IDXGIResource1")
        .CreateSharedHandle(
            None,
            DXGI_SHARED_RESOURCE_READ.0 | DXGI_SHARED_RESOURCE_WRITE.0,
            windows::core::PCWSTR::null(),
        )
        .expect("producer shared handle");
    let mut view = None;
    device
        .CreateRenderTargetView(&texture, None, Some(&mut view))
        .expect("producer render target");
    SharedProducerTexture {
        device,
        context,
        view: view.expect("producer render target"),
        _texture: texture,
        handle,
    }
}

unsafe fn render_until_presented(renderer: &mut WindowsD3d11Renderer) {
    for _ in 0..500 {
        if renderer
            .render([0.0, 0.0, 0.0, 1.0])
            .expect("render")
            .is_some()
        {
            return;
        }
        pump_test_window_messages();
        std::thread::sleep(Duration::from_millis(1));
    }
    panic!("the renderer did not present within 500 attempts");
}

unsafe fn import_and_wait(
    renderer: &mut WindowsD3d11Renderer,
    producer: &SharedProducerTexture,
    content_rect: (u32, u32, u32, u32),
) {
    let submission = renderer
        .begin_import_shared_texture(
            producer.handle.0 as usize,
            320,
            200,
            content_rect,
            (0, 0, 320, 200),
        )
        .expect("import");
    assert!(
        submission.wait().expect("copy"),
        "single in-flight copy was dropped"
    );
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn dedicated_copy_device_presents_full_and_dirty_rect_frames() {
    unsafe {
        set_dedicated_copy_device_requested(true);
        let hwnd = create_test_window(336, 239);
        let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        set_dedicated_copy_device_requested(false);
        assert!(
            renderer.dedicated_copy_requested,
            "new renderers inherit the process flag"
        );
        let producer = create_shared_producer_texture(&renderer, 320, 200);
        let inside = (100, 60);
        let outside = (10, 10);

        producer.paint([1.0, 0.0, 0.0, 1.0]);
        import_and_wait(&mut renderer, &producer, (0, 0, 320, 200));
        assert!(renderer.dedicated_copy_device_active());
        render_until_presented(&mut renderer);
        let full = read_presented_source_pixels(&renderer, &[inside, outside]);
        assert_eq!(
            full,
            vec![[0, 0, 255, 255], [0, 0, 255, 255]],
            "full red frame (BGRA)"
        );

        producer.paint([0.0, 1.0, 0.0, 1.0]);
        import_and_wait(&mut renderer, &producer, (80, 40, 80, 60));
        render_until_presented(&mut renderer);
        let partial = read_presented_source_pixels(&renderer, &[inside, outside]);
        assert_eq!(
            partial[0],
            [0, 255, 0, 255],
            "dirty rect shows the new frame"
        );
        assert_eq!(
            partial[1],
            [0, 0, 255, 255],
            "pixels outside the dirty rect keep the previous frame"
        );
        assert_eq!(renderer.shared_texture_partial_copy_count, 1);

        for frame in 0..8 {
            let shade = if frame % 2 == 0 { 1.0 } else { 0.0 };
            producer.paint([shade, 0.0, 1.0 - shade, 1.0]);
            import_and_wait(&mut renderer, &producer, (0, 0, 320, 200));
            render_until_presented(&mut renderer);
            let expected = if frame % 2 == 0 {
                [0, 0, 255, 255]
            } else {
                [255, 0, 0, 255]
            };
            assert_eq!(
                read_presented_source_pixels(&renderer, &[inside])[0],
                expected,
                "ring frame {frame}"
            );
        }
        assert_eq!(renderer.dedicated_copy_count, 10);

        renderer.set_dedicated_copy_device(false);
        assert!(!renderer.dedicated_copy_device_active());
        producer.paint([0.0, 0.0, 1.0, 1.0]);
        import_and_wait(&mut renderer, &producer, (0, 0, 320, 200));
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[inside])[0],
            [255, 0, 0, 255]
        );
        assert_eq!(
            renderer.dedicated_copy_count, 10,
            "disabled option returns to the host path"
        );
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn copy_diagnostics_report_gpu_timing_and_same_adapter_luids() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        let producer = create_shared_producer_texture(&renderer, 320, 200);
        for _ in 0..(GPU_COPY_TIMING_SAMPLE_INTERVAL * 3 + 1) {
            import_and_wait(&mut renderer, &producer, (0, 0, 320, 200));
            renderer.render([0.0, 0.0, 0.0, 1.0]).expect("render");
            pump_test_window_messages();
        }
        let timing = renderer.shared_texture_copy_gpu_timing_diagnostics();
        assert_eq!(timing["sampleInterval"], GPU_COPY_TIMING_SAMPLE_INTERVAL);
        assert!(timing["sampleCount"].as_u64().unwrap() >= 2, "{timing}");
        assert!(timing["meanMs"].as_f64().unwrap() > 0.0, "{timing}");
        let adapters = renderer.adapter_diagnostics();
        assert!(adapters["hostAdapterLuid"].is_string(), "{adapters}");
        assert_eq!(
            adapters["textureAdapterLuid"], adapters["hostAdapterLuid"],
            "{adapters}"
        );
        assert_eq!(adapters["crossAdapterTexture"], false, "{adapters}");
        assert!(adapters["outputAdapterLuid"].is_string(), "{adapters}");
        let wait = renderer.frame_latency_wait_diagnostics();
        assert_eq!(wait["bypassed"], false, "{wait}");
        assert_eq!(
            wait["bypassTimeoutThreshold"],
            FRAME_LATENCY_WAIT_BYPASS_TIMEOUTS
        );
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn output_adapter_resolves_from_the_window_monitor_without_a_containing_output() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let renderer =
            WindowsD3d11Renderer::new_with_adapter(hwnd, 320, 200, None, false).expect("renderer");
        assert!(renderer.swap_chain.is_none());
        let adapters = renderer.adapter_diagnostics();
        assert!(
            adapters["outputAdapterLuid"].is_string(),
            "the monitor lookup must not depend on GetContainingOutput: {adapters}"
        );
        assert!(adapters["crossAdapterPresent"].is_boolean(), "{adapters}");
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn a_visible_stall_latch_rearms_from_render_without_a_window_transition() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        render_until_presented(&mut renderer);
        let generation = renderer.frame_latency_wait_generation;
        for _ in 0..FRAME_LATENCY_WAIT_BYPASS_TIMEOUTS {
            renderer.record_frame_latency_timeout(generation, false);
        }
        assert!(
            renderer.frame_latency_wait_bypassed(),
            "three visible timeouts latch the bypass"
        );
        for _ in 0..500 {
            if !renderer.frame_latency_wait_bypassed() {
                break;
            }
            renderer.render([0.0, 0.0, 0.0, 1.0]).expect("render");
            pump_test_window_messages();
            std::thread::sleep(Duration::from_millis(2));
        }
        assert!(
            !renderer.frame_latency_wait_bypassed(),
            "a waitable that signals again must re-arm without minimize or occlusion"
        );
        assert_eq!(renderer.frame_latency_wait_diagnostics()["rearmCount"], 1);
        assert_eq!(wm::IsIconic(hwnd), 0);
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn the_swap_chain_queues_at_most_one_frame_ahead_of_the_display() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        let swap_chain: IDXGISwapChain2 = renderer
            .swap_chain
            .as_ref()
            .expect("swap chain")
            .cast()
            .expect("IDXGISwapChain2");
        assert_eq!(
            swap_chain.GetMaximumFrameLatency().expect("frame latency"),
            MAXIMUM_FRAME_LATENCY
        );
        assert_eq!(
            MAXIMUM_FRAME_LATENCY, 1,
            "each queued frame adds a refresh of input lag"
        );
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn a_restore_without_a_minimized_render_rearms_a_latched_wait() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        render_until_presented(&mut renderer);
        let generation = renderer.frame_latency_wait_generation;
        for _ in 0..FRAME_LATENCY_WAIT_BYPASS_TIMEOUTS {
            renderer.record_frame_latency_timeout(generation, false);
        }
        assert!(renderer.frame_latency_wait_bypassed());
        wm::ShowWindow(hwnd, wm::SW_MINIMIZE);
        pump_test_window_messages();
        assert_ne!(wm::IsIconic(hwnd), 0);
        assert!(!renderer
            .sync_window_presentation_state()
            .expect("minimized pump"));
        wm::ShowWindow(hwnd, wm::SW_RESTORE);
        pump_test_window_messages();
        assert_eq!(wm::IsIconic(hwnd), 0);
        assert!(
            renderer
                .sync_window_presentation_state()
                .expect("restored pump"),
            "the first pump after a restore resumes presentation"
        );
        assert!(
            !renderer.frame_latency_wait_bypassed(),
            "a restore re-arms the wait even though nothing rendered while minimized"
        );
        assert_eq!(renderer.frame_latency_wait_diagnostics()["rearmCount"], 1);
        assert!(!renderer
            .sync_window_presentation_state()
            .expect("steady pump"));
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn the_pump_probes_the_end_of_occlusion_without_a_new_frame() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        render_until_presented(&mut renderer);
        renderer.present_occluded = true;
        assert!(
            renderer
                .sync_window_presentation_state()
                .expect("occlusion probe"),
            "a visible window ends occlusion on the next pump"
        );
        assert!(!renderer.present_occluded());
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}

unsafe fn dedicated_renderer_with_pending_red(
    hwnd: *mut c_void,
) -> (WindowsD3d11Renderer, SharedProducerTexture) {
    let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
    renderer.set_dedicated_copy_device(true);
    let producer = create_shared_producer_texture(&renderer, 320, 200);
    producer.paint([1.0, 0.0, 0.0, 1.0]);
    import_and_wait(&mut renderer, &producer, (0, 0, 320, 200));
    assert!(renderer.dedicated_copy_device_active());
    (renderer, producer)
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn rejected_synchronous_import_keeps_the_pending_dedicated_frame() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        let pending = renderer.dedicated_copy.as_ref().unwrap().pending.unwrap();
        producer.paint([0.0, 1.0, 0.0, 1.0]);
        let error = renderer
            .import_shared_texture(
                producer.handle.0 as usize,
                319,
                200,
                (0, 0, 319, 200),
                (0, 0, 319, 200),
            )
            .expect_err("mismatched width");
        assert!(error.contains("320x200, expected 319x200"), "{error}");
        let dedicated = renderer.dedicated_copy.as_ref().unwrap();
        assert_eq!(dedicated.pending, Some(pending));
        assert_eq!(dedicated.newest, Some(pending.0));
        assert_eq!(renderer.shared_texture_import_count(), 1);
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(100, 60)])[0],
            [0, 0, 255, 255]
        );
        import_and_wait(&mut renderer, &producer, (80, 40, 60, 60));
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(10, 10), (100, 60)]),
            vec![[0, 0, 255, 255], [0, 255, 0, 255]]
        );
        drop(renderer);
        drop(producer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn failed_synchronous_completion_keeps_the_pending_dedicated_frame() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        let pending = renderer.dedicated_copy.as_ref().unwrap().pending.unwrap();
        let failed = "Timed out waiting for the Electron shared texture copy";
        renderer.synchronous_copy_failure = Some(failed.to_owned());
        producer.paint([0.0, 1.0, 0.0, 1.0]);
        let error = renderer
            .import_shared_texture(
                producer.handle.0 as usize,
                320,
                200,
                (0, 0, 320, 200),
                (0, 0, 320, 200),
            )
            .expect_err("failed synchronous completion");
        assert_eq!(error, failed);
        assert!(renderer.synchronous_copy_failure.is_none());
        let dedicated = renderer.dedicated_copy.as_ref().unwrap();
        assert_eq!(dedicated.pending, Some(pending));
        assert_eq!(dedicated.newest, Some(pending.0));
        assert!(renderer.source_texture.is_none());
        assert_eq!(renderer.shared_texture_import_count(), 1);
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(100, 60)])[0],
            [0, 0, 255, 255]
        );
        drop(renderer);
        drop(producer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn failed_host_copies_leave_full_and_partial_pixels_unpublished() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        let producer = create_shared_producer_texture(&renderer, 352, 224);
        let viewport = (18, 12, 320, 200);
        let patch = (98, 52, 60, 60);
        let import = |renderer: &mut WindowsD3d11Renderer, damage| {
            renderer.import_shared_texture(producer.handle.0 as usize, 352, 224, damage, viewport)
        };
        let red = [0, 0, 255, 255];
        let blue = [255, 0, 0, 255];
        let sample = |renderer: &mut WindowsD3d11Renderer| {
            render_until_presented(renderer);
            read_presented_source_pixels(renderer, &[(10, 10), (80, 40), (139, 99), (140, 100)])
        };
        producer.paint([1.0, 0.0, 0.0, 1.0]);
        import(&mut renderer, viewport).expect("initial red texture");
        assert_eq!(sample(&mut renderer), vec![red; 4]);
        let first = renderer.source_texture.clone();
        for damage in [viewport, patch] {
            producer.paint([0.0, 1.0, 0.0, 1.0]);
            let failed = "Timed out waiting for the Electron shared texture copy";
            renderer.synchronous_copy_failure = Some(failed.to_owned());
            assert_eq!(import(&mut renderer, damage).unwrap_err(), failed);
            assert!(renderer.synchronous_copy_failure.is_none());
            assert_eq!(renderer.source_texture, first);
            assert_eq!(renderer.shared_texture_import_count(), 1);
            assert_eq!(sample(&mut renderer), vec![red; 4]);
        }
        producer.paint([0.0, 0.0, 1.0, 1.0]);
        import(&mut renderer, patch).expect("successful partial blue patch");
        assert_eq!(sample(&mut renderer), vec![red, blue, blue, red]);
        assert_eq!(renderer.source_texture, first);
        let spare = renderer.host_copy_spare.as_ref().unwrap().0.clone();
        import(&mut renderer, viewport).expect("publish full blue from spare");
        assert_eq!(sample(&mut renderer), vec![blue; 4]);
        assert_eq!(renderer.source_texture.as_ref(), Some(&spare));
        assert_eq!(
            renderer.host_copy_spare.as_ref().map(|pair| &pair.0),
            first.as_ref()
        );
        assert_eq!(renderer.shared_texture_import_count(), 3);
        assert_eq!(renderer.shared_texture_full_copy_count(), 2);
        assert_eq!(renderer.shared_texture_partial_copy_count(), 1);
        assert_eq!(renderer.shared_texture_storage_recreate_count(), 1);
        drop(renderer);
        drop(producer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn dropped_resize_keeps_the_pending_frame_and_invalidates_the_damage_base() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        let pending = renderer.dedicated_copy.as_ref().unwrap().pending.unwrap();
        let slots: Vec<_> = (0..renderer.shared_texture_copy_slots.len())
            .map(|_| {
                try_reserve_shared_texture_copy_slot(&renderer.shared_texture_copy_slots)
                    .expect("slot")
            })
            .collect();
        assert!(!slots.is_empty());
        producer.paint([0.0, 1.0, 0.0, 1.0]);
        let result = renderer
            .begin_import_shared_texture(
                producer.handle.0 as usize,
                320,
                200,
                (0, 0, 80, 40),
                (0, 0, 319, 200),
            )
            .expect("resize import");
        assert!(matches!(result, SharedTextureImportSubmission::Dropped));
        drop(slots);
        let dedicated = renderer.dedicated_copy.as_ref().unwrap();
        assert_eq!(dedicated.ring_width, 320);
        assert_eq!(dedicated.pending, Some(pending));
        assert_eq!(dedicated.newest, None);
        assert_eq!(renderer.shared_texture_import_count(), 1);
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(100, 60)])[0],
            [0, 0, 255, 255]
        );
        import_and_wait(&mut renderer, &producer, (0, 0, 80, 40));
        assert_eq!(renderer.shared_texture_full_copy_count(), 2);
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(10, 10), (100, 60)]),
            vec![[0, 255, 0, 255], [0, 255, 0, 255]]
        );
        drop(renderer);
        drop(producer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn a_full_dedicated_ring_drops_damage_and_forces_a_full_refresh() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        render_until_presented(&mut renderer);
        let dedicated = renderer.dedicated_copy.as_mut().unwrap();
        let displayed = dedicated.displayed.unwrap();
        let held = dedicated.next_sampled_value + 1;
        let recorded: Vec<_> = dedicated
            .ring
            .iter_mut()
            .map(|slot| std::mem::replace(&mut slot.last_sampled_value, held))
            .collect();
        producer.paint([0.0, 1.0, 0.0, 1.0]);
        let submission = renderer
            .begin_import_shared_texture(
                producer.handle.0 as usize,
                320,
                200,
                (0, 0, 80, 40),
                (0, 0, 320, 200),
            )
            .expect("import");
        assert!(matches!(submission, SharedTextureImportSubmission::Dropped));
        assert_eq!(renderer.shared_texture_copy_saturation_drop_count(), 1);
        assert_eq!(renderer.shared_texture_import_count(), 1);
        assert_eq!(renderer.dedicated_copy_count, 1);
        assert_eq!(renderer.shared_texture_copies_in_flight(), 0);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(10, 10)])[0],
            [0, 0, 255, 255]
        );
        let dedicated = renderer.dedicated_copy.as_mut().unwrap();
        assert_eq!(dedicated.displayed, Some(displayed));
        assert_eq!(dedicated.pending, None);
        assert_eq!(dedicated.newest, None);
        for (slot, value) in dedicated.ring.iter_mut().zip(recorded) {
            slot.last_sampled_value = value;
        }
        import_and_wait(&mut renderer, &producer, (80, 40, 60, 60));
        assert_eq!(renderer.shared_texture_full_copy_count(), 2);
        assert_eq!(renderer.shared_texture_partial_copy_count(), 0);
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(10, 10), (100, 60)]),
            vec![[0, 255, 0, 255], [0, 255, 0, 255]]
        );
        drop(renderer);
        drop(producer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn dedicated_copy_retains_the_last_partial_frame_across_sampling_pressure_and_suspend() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        render_until_presented(&mut renderer);
        let dedicated = renderer.dedicated_copy.as_mut().unwrap();
        let displayed = dedicated.displayed.unwrap();
        let held = dedicated.next_sampled_value + 1;
        dedicated.ring[displayed].last_sampled_value = held;
        dedicated.ring[(displayed + 1) % 4].last_sampled_value = held;

        renderer.frame_latency_ready_permits = 1;
        for frame in 0..10 {
            if frame == 5 {
                renderer.suspend_presentation();
                assert!(!renderer.present_busy());
            }
            let (color, x) = if frame % 2 == 0 {
                ([0.0, 1.0, 0.0, 1.0], 80)
            } else {
                ([0.0, 0.0, 1.0, 1.0], 180)
            };
            producer.paint(color);
            import_and_wait(&mut renderer, &producer, (x, 40, 60, 60));
            assert!(renderer.render([0.0, 0.0, 0.0, 1.0]).unwrap().is_none());
            assert!(renderer.present_busy());
            assert_eq!(renderer.frame_latency_ready_permits, 1);
            assert_eq!(renderer.shared_texture_copies_in_flight(), 0);
        }
        let dedicated = renderer.dedicated_copy.as_mut().unwrap();
        assert_eq!(dedicated.displayed, Some(displayed));
        let pending = dedicated.pending.unwrap().0;
        assert_ne!(pending, displayed);
        renderer
            .shared_texture_copy_context4
            .as_ref()
            .unwrap()
            .Signal(&dedicated.sampled_fence, held)
            .unwrap();
        dedicated.next_sampled_value = held;
        renderer.context.Flush();
        render_until_presented(&mut renderer);
        assert_eq!(
            renderer.dedicated_copy.as_ref().unwrap().displayed,
            Some(pending)
        );
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(10, 10), (100, 60), (200, 60)]),
            vec![[0, 0, 255, 255], [0, 255, 0, 255], [255, 0, 0, 255]]
        );
        drop(renderer);
        drop(producer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn newer_host_and_cpu_frames_replace_a_pending_dedicated_frame() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let green = [0u8, 255, 0, 255];
        let red = [0u8, 0, 255, 255];

        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        producer.paint([0.0, 1.0, 0.0, 1.0]);
        renderer
            .import_shared_texture(
                producer.handle.0 as usize,
                320,
                200,
                (0, 0, 320, 200),
                (0, 0, 320, 200),
            )
            .expect("synchronous host import");
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(100, 60)])[0],
            green,
            "a synchronous host frame must not be replaced by the older dedicated frame"
        );
        drop(renderer);
        drop(producer);

        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        let pixels: Vec<u8> = green.iter().copied().cycle().take(320 * 200 * 4).collect();
        renderer
            .upload_cpu_frame(&pixels, 320, 200)
            .expect("cpu frame");
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(100, 60)])[0],
            green,
            "a CPU frame must not be replaced by the older dedicated frame"
        );
        drop(renderer);
        drop(producer);

        let (mut renderer, producer) = dedicated_renderer_with_pending_red(hwnd);
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(100, 60)])[0],
            red
        );
        producer.paint([0.0, 1.0, 0.0, 1.0]);
        import_and_wait(&mut renderer, &producer, (0, 0, 320, 200));
        renderer.set_dedicated_copy_device(false);
        render_until_presented(&mut renderer);
        assert_eq!(
            read_presented_source_pixels(&renderer, &[(100, 60)])[0],
            green,
            "disabling the device keeps its newest never-shown frame"
        );
        drop(renderer);
        drop(producer);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn a_failed_attach_after_an_adapter_switch_is_terminal_and_not_retried() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let blocker = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("blocking swap chain");
        let mut renderer =
            WindowsD3d11Renderer::new_with_adapter(hwnd, 320, 200, None, false).expect("renderer");
        let producer = create_shared_producer_texture(&renderer, 320, 200);
        let error = renderer
            .switch_to_shared_texture_adapter(
                hwnd,
                producer.handle.0 as usize,
                320,
                200,
                (0, 0, 320, 200),
                (0, 0, 320, 200),
            )
            .expect_err("another swap chain owns the window");
        assert!(
            error.contains("could not be attached after an adapter switch"),
            "{error}"
        );
        assert!(!is_device_lost_error(&error), "{error}");
        assert!(!is_shared_texture_adapter_open_error(&error), "{error}");
        let import = renderer.begin_import_shared_texture(
            producer.handle.0 as usize,
            320,
            200,
            (0, 0, 320, 200),
            (0, 0, 320, 200),
        );
        assert_eq!(
            import.err().as_deref(),
            Some(error.as_str()),
            "imports must not re-enter the switch"
        );
        assert_eq!(
            renderer.render([0.0, 0.0, 0.0, 1.0]).err().as_deref(),
            Some(error.as_str())
        );
        drop(renderer);
        drop(blocker);
        wm::DestroyWindow(hwnd);
    }
}

#[test]
#[ignore = "requires a real GPU and a visible desktop"]
fn adapter_switch_attaches_a_new_swap_chain_to_the_same_window() {
    unsafe {
        let hwnd = create_test_window(336, 239);
        let mut renderer = WindowsD3d11Renderer::new(hwnd, 320, 200).expect("renderer");
        renderer.render([0.0, 0.0, 0.0, 1.0]).expect("first render");
        let producer = create_shared_producer_texture(&renderer, 320, 200);
        let worker_handle = renderer
            .duplicate_frame_latency_wait_handle()
            .expect("duplicate waitable")
            .expect("waitable handle");
        for attempt in 1..=3 {
            renderer
                .switch_to_shared_texture_adapter(
                    hwnd,
                    producer.handle.0 as usize,
                    320,
                    200,
                    (0, 0, 320, 200),
                    (0, 0, 320, 200),
                )
                .unwrap_or_else(|error| panic!("switch {attempt} failed: {error}"));
            pump_test_window_messages();
            assert!(renderer.frame_latency_waitable());
            renderer
                .render([0.0, 0.0, 0.0, 1.0])
                .expect("render after switch");
        }
        drop(worker_handle);
        drop(renderer);
        wm::DestroyWindow(hwnd);
    }
}
