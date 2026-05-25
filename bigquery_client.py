import json
import pandas as pd
from google.oauth2 import service_account
from google.cloud import bigquery

def get_bq_client(credentials_json_str: str):
    """
    Crea y retorna un cliente de BigQuery a partir de un string JSON de credenciales de cuenta de servicio.
    """
    if not credentials_json_str or credentials_json_str.strip() == "":
        raise ValueError("Las credenciales de BigQuery no pueden estar vacías.")
    
    try:
        credentials_dict = json.loads(credentials_json_str)
        credentials = service_account.Credentials.from_service_account_info(credentials_dict)
        client = bigquery.Client(credentials=credentials, project=credentials.project_id)
        return client
    except Exception as e:
        raise ValueError(f"Error al parsear o autenticar las credenciales de BigQuery: {str(e)}")

def test_bq_connection(credentials_json_str: str) -> dict:
    """
    Prueba la conexión a BigQuery ejecutando una consulta simple.
    """
    try:
        client = get_bq_client(credentials_json_str)
        # Ejecuta una consulta de prueba rápida
        query_job = client.query("SELECT 1 AS test_val")
        results = query_job.result()
        for row in results:
            if row.test_val == 1:
                return {"success": True, "message": "¡Conexión a BigQuery exitosa! Proyecto: " + client.project}
        return {"success": False, "message": "No se recibió la respuesta esperada de BigQuery."}
    except Exception as e:
        return {"success": False, "message": f"Fallo en la conexión: {str(e)}"}

def fetch_bq_data(credentials_json_str: str, query: str) -> pd.DataFrame:
    """
    Ejecuta una consulta SQL en BigQuery y retorna el resultado como un DataFrame de pandas.
    """
    try:
        client = get_bq_client(credentials_json_str)
        query_job = client.query(query)
        df = query_job.to_dataframe()
        return df
    except Exception as e:
        raise RuntimeError(f"Error al ejecutar consulta en BigQuery: {str(e)}")

def upload_df_to_bq(credentials_json_str: str, df: pd.DataFrame, dataset_id: str, table_id: str, write_disposition: str = "WRITE_TRUNCATE") -> dict:
    """
    Carga un DataFrame de pandas a una tabla de BigQuery.
    """
    try:
        client = get_bq_client(credentials_json_str)
        table_ref = f"{client.project}.{dataset_id}.{table_id}"
        
        job_config = bigquery.LoadJobConfig(
            write_disposition=write_disposition,
            autodetect=True
        )
        
        job = client.load_table_from_dataframe(df, table_ref, job_config=job_config)
        job.result()  # Esperar a que la carga termine
        
        return {
            "success": True, 
            "message": f"Se cargaron exitosamente {len(df)} filas en la tabla '{table_ref}'."
        }
    except Exception as e:
        return {"success": False, "message": f"Error al cargar datos a BigQuery: {str(e)}"}
