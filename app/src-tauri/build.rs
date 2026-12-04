use flate2::{write::GzEncoder, Compression};
use std::{env, fs::File, io, path::Path};

fn compress(database_name: &str) {
    let database = Path::new("../../build").join(database_name);
    println!("cargo:rerun-if-changed={}", database.display());
    let mut source = File::open(&database).expect(
        "Prepare the bundled databases with node app/src-tauri/prepare.mjs before compiling.",
    );
    let compressed =
        Path::new(&env::var_os("OUT_DIR").unwrap()).join(format!("{database_name}.gz"));
    let mut encoder = GzEncoder::new(File::create(compressed).unwrap(), Compression::fast());
    io::copy(&mut source, &mut encoder).expect("Compress the bundled public snapshot");
    encoder
        .finish()
        .expect("Finish the bundled public snapshot");
}

fn main() {
    compress("content.sqlite3");
    compress("literature.sqlite3");
    println!("cargo:rerun-if-changed=../../build/manifest.json");
    println!("cargo:rerun-if-changed=../../build/literature-manifest.json");
    println!("cargo:rerun-if-changed=../src/queries.json");
    println!("cargo:rerun-if-changed=../src/literature-queries.json");
    tauri_build::build();
}
