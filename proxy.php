<?php
/**
 * Clean CORS Proxy for Mensa API (PHP 8.5+ Compatible)
 */

// 1. Prevent PHP from outputting warnings/errors to the browser 
// (which breaks JSON parsing in the frontend)
ini_set('display_errors', 0);
error_reporting(E_ALL & ~E_DEPRECATED);

// 2. Allow any origin
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

// 3. Handle Preflight
if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit;
}

// 4. Target API Base
$apiBaseUrl = 'https://hhg-kl.eu/api/v1';
$path = $_GET['path'] ?? '';
$targetUrl = $apiBaseUrl . '/' . ltrim($path, '/');

// 5. Initialize Request
$ch = curl_init($targetUrl);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $postData = file_get_contents('php://input');
    curl_setopt($ch, CURLOPT_POST, 1);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $postData);
}

curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json',
    'Accept: application/json'
]);

curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);

// 6. Finalizing
// NOTE: curl_close($ch) is removed because it's deprecated in 8.5 
// and PHP cleans it up automatically once the script ends.

http_response_code($httpCode);
header('Content-Type: application/json');
echo $response;