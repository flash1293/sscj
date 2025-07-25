use std::convert::Infallible;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use http_body_util::{Full, BodyExt};
use hyper::body::{Bytes, Incoming};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response, Method, StatusCode};
use tokio::net::TcpListener;
use hyper_util::rt::TokioIo;
use serde_json::Value;

mod sscj;

async fn handle_sscj(req: Request<Incoming>, sscj_instance: Arc<Mutex<sscj::SSCJ>>) -> Result<Response<Full<Bytes>>, Infallible> {
    let whole_body = req.collect().await.unwrap();
    let encoded_request = whole_body.to_bytes();

    let decoded_data = {
        let mut sscj = sscj_instance.lock().unwrap();
        sscj.decode(encoded_request)
    };

    let encoded_response = {
        let mut sscj = sscj_instance.lock().unwrap();
        sscj.encode(&decoded_data)
    };

    Ok(Response::new(Full::new(encoded_response)))
}

async fn handle_json(req: Request<Incoming>) -> Result<Response<Full<Bytes>>, Infallible> {
    let whole_body = req.collect().await.unwrap();
    let json_bytes = whole_body.to_bytes();

    let parsed_json: Value = serde_json::from_slice(&json_bytes).unwrap();
    let response_json_bytes = serde_json::to_vec(&parsed_json).unwrap();

    Ok(Response::new(Full::new(Bytes::from(response_json_bytes))))
}

async fn router(req: Request<Incoming>, sscj_instance: Arc<Mutex<sscj::SSCJ>>) -> Result<Response<Full<Bytes>>, Infallible> {
    match (req.method(), req.uri().path()) {
        (&Method::POST, "/") => handle_sscj(req, sscj_instance).await,
        (&Method::POST, "/json") => handle_json(req).await,
        _ => {
            let mut not_found = Response::new(Full::new(Bytes::from("Not Found")));
            *not_found.status_mut() = StatusCode::NOT_FOUND;
            Ok(not_found)
        }
    }
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let addr = SocketAddr::from(([127, 0, 0, 1], 3001));

    let listener = TcpListener::bind(addr).await?;

    println!("Rust SSCJ server listening on {}", addr);

    let sscj_instance = Arc::new(Mutex::new(sscj::SSCJ::new()));

    loop {
        let (stream, _) = listener.accept().await?;
        let io = TokioIo::new(stream);
        let sscj_instance_clone = sscj_instance.clone();

        tokio::task::spawn(async move {
            if let Err(err) = http1::Builder::new()
                .serve_connection(io, service_fn(move |req| router(req, sscj_instance_clone.clone())))
                .await
            {
                
            }
        });
    }
}
