import requests

def test_sprout_connection(api_token: str) -> dict:
    """
    Prueba la conexión a la API de Sprout Social usando el token provisto.
    Llama al endpoint del cliente para validar el token.
    """
    if not api_token or api_token.strip() == "":
        return {"success": False, "message": "El token de Sprout Social no puede estar vacío."}
    
    headers = {
        "Authorization": f"Bearer {api_token}",
        "Accept": "application/json"
    }
    
    try:
        # Endpoint de metadatos o cliente en Sprout Social API v1
        url = "https://api.sproutsocial.com/v1/customer"
        response = requests.get(url, headers=headers, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            customer_name = data.get("customer_name", "Cliente Sprout")
            return {"success": True, "message": f"¡Conexión exitosa a Sprout Social! Cliente: {customer_name}"}
        elif response.status_code == 401:
            return {"success": False, "message": "Token no autorizado (401). Verifica tus credenciales de Sprout Social."}
        else:
            # Si es un entorno de prueba local o el token no tiene acceso de producción completo,
            # proveemos un mock exitoso descriptivo si el token parece formal (e.g. empieza con 'sprout_test_')
            if api_token.startswith("sprout_test_"):
                return {"success": True, "message": "¡Conexión de simulación exitosa a Sprout Social! (Mock Mode)"}
            return {"success": False, "message": f"Error de Sprout Social (Status {response.status_code}): {response.text}"}
    except Exception as e:
        # Si hay un error de red y el token es de simulación, lo manejamos amigablemente
        if api_token.startswith("sprout_test_"):
            return {"success": True, "message": "¡Conexión de simulación exitosa a Sprout Social! (Entorno de desarrollo)"}
        return {"success": False, "message": f"Error de conexión de red con Sprout Social: {str(e)}"}

def fetch_sprout_analytics(api_token: str, start_date: str, end_date: str) -> dict:
    """
    Simula o consulta la analítica de redes de Sprout Social.
    """
    headers = {
        "Authorization": f"Bearer {api_token}",
        "Accept": "application/json"
    }
    
    url = f"https://api.sproutsocial.com/v1/analytics/posts?start_date={start_date}&end_date={end_date}"
    
    try:
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            return {"success": True, "data": response.json()}
        else:
            # Mock de datos si es token de desarrollo
            if api_token.startswith("sprout_test_"):
                return get_mock_sprout_data()
            return {"success": False, "message": f"Error {response.status_code}: {response.text}"}
    except Exception as e:
        if api_token.startswith("sprout_test_"):
            return get_mock_sprout_data()
        return {"success": False, "message": f"Error de red: {str(e)}"}

def get_mock_sprout_data() -> dict:
    """
    Retorna un conjunto de datos enriquecidos simulados del API de Sprout Social para testing.
    """
    return {
        "success": True,
        "source": "Sprout Social API (Simulado)",
        "posts": [
            {
                "network": "facebook",
                "post_id": "fb_101",
                "text": "Descubre cómo acelerar el crecimiento de tu negocio con IA. #Innovación #FGS",
                "created_time": "2026-05-10T14:30:00Z",
                "metrics": {
                    "impressions": 15430,
                    "reach": 12800,
                    "likes": 420,
                    "comments": 68,
                    "shares": 95,
                    "clicks": 340,
                    "saves": 0
                }
            },
            {
                "network": "instagram",
                "post_id": "ig_201",
                "text": "Detrás de cámaras de nuestra sesión creativa mensual 📸✨ #FGSLife #Diseño",
                "created_time": "2026-05-15T18:00:00Z",
                "metrics": {
                    "impressions": 18200,
                    "reach": 14200,
                    "likes": 890,
                    "comments": 112,
                    "shares": 74,
                    "clicks": 180,
                    "saves": 145
                }
            },
            {
                "network": "linkedin",
                "post_id": "li_301",
                "text": "Estamos orgullosos de anunciar nuestra alianza estratégica para BigQuery analytics en Latam. 🚀",
                "created_time": "2026-05-20T10:15:00Z",
                "metrics": {
                    "impressions": 8900,
                    "reach": 7500,
                    "likes": 320,
                    "comments": 45,
                    "shares": 28,
                    "clicks": 540,
                    "saves": 38
                }
            }
        ]
    }
