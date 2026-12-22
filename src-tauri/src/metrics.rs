#[cfg(target_os = "macos")]
mod macos {
    use std::mem;

    const MACH_TASK_BASIC_INFO: u32 = 20;

    #[repr(C)]
    #[derive(Default)]
    struct TimeValue {
        seconds: i32,
        microseconds: i32,
    }

    #[repr(C)]
    #[derive(Default)]
    struct MachTaskBasicInfo {
        virtual_size: u64,
        resident_size: u64,
        resident_size_max: u64,
        user_time: TimeValue,
        system_time: TimeValue,
        policy: i32,
        suspend_count: i32,
    }

    extern "C" {
        static mach_task_self_: u32;
        fn task_info(
            target_task: u32,
            flavor: u32,
            task_info_out: *mut MachTaskBasicInfo,
            task_info_out_cnt: *mut u32,
        ) -> i32;
    }

    pub fn current_rss_mb() -> Result<f64, String> {
        let mut info = MachTaskBasicInfo::default();
        let mut count = (mem::size_of::<MachTaskBasicInfo>() / mem::size_of::<u32>()) as u32;

        // SAFETY: `info` is validly initialized and `count` matches its exact size in u32 words.
        let status = unsafe { task_info(mach_task_self_, MACH_TASK_BASIC_INFO, &mut info, &mut count) };
        if status != 0 {
            return Err(format!("mach task_info failed with status {status}"));
        }

        Ok(info.resident_size as f64 / (1024.0 * 1024.0))
    }
}

#[cfg(target_os = "linux")]
mod linux {
    use std::fs;

    pub fn current_rss_mb() -> Result<f64, String> {
        let statm = fs::read_to_string("/proc/self/statm")
            .map_err(|err| format!("Failed to read /proc/self/statm: {err}"))?;
        let rss_pages: u64 = statm
            .split_whitespace()
            .nth(1)
            .ok_or_else(|| "Unexpected /proc/self/statm format".to_string())?
            .parse()
            .map_err(|err| format!("Failed to parse RSS page count: {err}"))?;

        const DEFAULT_PAGE_SIZE: f64 = 4096.0;
        Ok((rss_pages as f64 * DEFAULT_PAGE_SIZE) / (1024.0 * 1024.0))
    }
}

#[tauri::command]
pub fn get_memory_usage_mb() -> Result<f64, String> {
    #[cfg(target_os = "macos")]
    {
        return macos::current_rss_mb();
    }

    #[cfg(target_os = "linux")]
    {
        return linux::current_rss_mb();
    }

    #[cfg(not(any(target_os = "macos", target_os = "linux")))]
    {
        Err("Memory usage reporting is not supported on this platform.".to_string())
    }
}
