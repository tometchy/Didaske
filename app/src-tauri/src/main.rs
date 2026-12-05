#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let check = std::env::args().skip(1).find_map(|arg| match arg.as_str() {
        "--self-test-standalone" => Some(didaske_lib::standalone_self_test()),
        "--self-test" => Some(didaske_lib::self_test()),
        _ => None,
    });
    if let Some(result) = check {
        if let Err(error) = result {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    didaske_lib::run();
}
