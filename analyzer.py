import io
import re
import pandas as pd
import numpy as np

def robust_read_csv(contents_bytes: bytes) -> pd.DataFrame:
    """
    Lee archivos CSV de forma robusta probando múltiples codificaciones y separadores.
    Soporta comas, punto y coma (muy común en Excel en español) y tabuladores.
    """
    encodings = ['utf-8', 'latin-1', 'iso-8859-1', 'utf-16']
    separators = [',', ';', '\t']
    
    for encoding in encodings:
        for sep in separators:
            try:
                stream = io.BytesIO(contents_bytes)
                df = pd.read_csv(stream, sep=sep, encoding=encoding)
                if len(df.columns) > 1:
                    df.columns = [str(c).strip() for c in df.columns]
                    return df
            except Exception:
                continue
                
    try:
        df = pd.read_csv(io.BytesIO(contents_bytes))
        df.columns = [str(c).strip() for c in df.columns]
        return df
    except Exception as e:
        raise ValueError(f"No se pudo parsear el archivo CSV: {str(e)}")

# ==========================================
# MAPEO INTELIGENTE DE COLUMNAS (GUARDRAILS)
# ==========================================
COLUMN_MAPPINGS = {
    "impressions": [
        "impresiones", "impressions", "visualizaciones", "views", "reproducciones",
        "video views", "view count", "reproducciones de video", "impresiones de la publicación"
    ],
    "reach": [
        "alcance", "reach", "personas alcanzadas", "alcance promedio", "post reach",
        "alcance de la publicación"
    ],
    "likes": [
        "me gusta", "likes", "reacciones", "reactions", "like count", "reacción",
        "me gustas"
    ],
    "comments": [
        "comentarios", "comments", "comment count", "comentario"
    ],
    "shares": [
        "compartidos", "shares", "post shares", "veces compartido", "compartido"
    ],
    "saves": [
        "guardados", "saves", "saved", "veces guardado", "guardado"
    ],
    "clicks": [
        "clics", "clicks", "post clicks", "clics en el enlace", "link clicks",
        "todo tipo de clics", "clics en la publicación"
    ],
    "profile_visits": [
        "visitas al perfil", "profile views", "profile visits", "visitas",
        "visitas de perfil"
    ],
    "format": [
        "formato", "format", "tipo de publicación", "post type", "type", "tipo"
    ],
    "theme": [
        "tema", "theme", "eje de contenido", "categoría", "category"
    ],
    "copy": [
        "copy", "texto", "caption", "publicación", "post text", "title", "título",
        "contenido"
    ],
    "date": [
        "fecha", "date", "fecha de publicación", "published", "created_time",
        "post date", "time", "hora"
    ],
    "video_full_views": [
        "reproducciones completas", "full views", "completed views", "100% views",
        "reproducciones al 100%", "video_full_views", "views_100"
    ]
}

def find_column(df: pd.DataFrame, key: str, default_val: float = 0.0) -> str:
    """
    Encuentra de manera difusa la columna adecuada en el DataFrame.
    """
    cols = [str(c).lower().strip() for c in df.columns]
    mapping_list = COLUMN_MAPPINGS.get(key, [])
    
    # 1. Búsqueda exacta
    for name in mapping_list:
        if name in cols:
            idx = cols.index(name)
            return df.columns[idx]
            
    # 2. Búsqueda por sub-string
    for name in mapping_list:
        for idx, col in enumerate(cols):
            if name in col or col in name:
                return df.columns[idx]
                
    return None

def extract_metric(row, col_name, default=0):
    if not col_name or col_name not in row:
        return default
    val = row[col_name]
    if pd.isna(val):
        return default
    if isinstance(val, (int, float)):
        return val
    # Si es string, limpiar caracteres no numéricos
    try:
        val_str = re.sub(r"[^\d\.\-]", "", str(val))
        return float(val_str) if "." in val_str else int(val_str)
    except:
        return default

# ==========================================
# PROCESADORES POR RED SOCIAL (TAREA 1)
# ==========================================

def process_facebook_data(df: pd.DataFrame) -> dict:
    """
    Estandariza los contenidos de Facebook.
    """
    col_reach = find_column(df, "reach")
    col_likes = find_column(df, "likes")
    col_comments = find_column(df, "comments")
    col_shares = find_column(df, "shares")
    col_clicks = find_column(df, "clicks")
    col_profile = find_column(df, "profile_visits")
    col_impressions = find_column(df, "impressions")
    col_copy = find_column(df, "copy")
    col_format = find_column(df, "format")
    col_date = find_column(df, "date")
    col_theme = find_column(df, "theme")
    col_full_views = find_column(df, "video_full_views")

    posts = []
    
    for idx, row in df.iterrows():
        reach = extract_metric(row, col_reach, 1) # Evitar división por cero
        reach = 1 if reach == 0 else reach
        
        likes = extract_metric(row, col_likes, 0)
        comments = extract_metric(row, col_comments, 0)
        shares = extract_metric(row, col_shares, 0)
        clicks = extract_metric(row, col_clicks, 0)
        profile = extract_metric(row, col_profile, 0)
        impressions = extract_metric(row, col_impressions, reach) # Por defecto al menos reach
        full_views = extract_metric(row, col_full_views, 0)
        
        # Interacciones totales (likes + comments + shares + clicks + profile visits)
        interactions = likes + comments + shares + clicks + profile
        
        # Engagement rate = (Total Interacciones / Alcance) * 100 (Guardrail Facebook/Instagram)
        er = (interactions / reach) * 100
        
        copy_text = str(row[col_copy]) if col_copy else f"Publicación #{idx+1}"
        post_format = str(row[col_format]) if col_format else "Post"
        post_date = str(row[col_date]) if col_date else "N/A"
        post_theme = str(row[col_theme]) if col_theme else "General"
        
        posts.append({
            "id": idx + 1,
            "copy": copy_text,
            "format": post_format,
            "theme": post_theme,
            "date": post_date,
            "impressions": impressions,
            "reach": reach,
            "likes": likes,
            "comments": comments,
            "shares": shares,
            "clicks": clicks,
            "profile_visits": profile,
            "interactions": interactions,
            "engagement_rate": er,
            "video_full_views": full_views
        })
        
    posts_df = pd.DataFrame(posts)
    if posts_df.empty:
        return {"summary": {}, "posts": [], "top": [], "bottom": []}
        
    # Calcular consolidados
    total_impressions = int(posts_df["impressions"].sum())
    avg_reach = float(posts_df["reach"].mean())
    total_interactions = int(posts_df["interactions"].sum())
    avg_er = float(posts_df["engagement_rate"].mean())
    
    # KPIs específicos
    total_clicks = int(posts_df["clicks"].sum())
    total_full_views = int(posts_df["video_full_views"].sum())
    ctr = (total_clicks / total_impressions * 100) if total_impressions > 0 else 0.0
    full_view_pct = (total_full_views / total_impressions * 100) if total_impressions > 0 else 0.0
    
    # Rankings
    ranked_posts = posts_df.sort_values(by="interactions", ascending=False).to_dict(orient="records")
    top_2 = ranked_posts[:2]
    bottom_2 = ranked_posts[-2:][::-1] if len(ranked_posts) >= 4 else ranked_posts[2:][::-1]
    
    return {
        "summary": {
            "impressions": total_impressions,
            "avg_reach": avg_reach,
            "interactions": total_interactions,
            "engagement_rate": avg_er,
            "clicks": total_clicks,
            "ctr": ctr,
            "video_full_views": total_full_views,
            "full_view_pct": full_view_pct
        },
        "posts": ranked_posts,
        "top": top_2,
        "bottom": bottom_2
    }

def process_instagram_data(df: pd.DataFrame) -> dict:
    """
    Estandariza los contenidos de Instagram.
    """
    col_reach = find_column(df, "reach")
    col_likes = find_column(df, "likes")
    col_comments = find_column(df, "comments")
    col_shares = find_column(df, "shares")
    col_saves = find_column(df, "saves")
    col_profile = find_column(df, "profile_visits")
    col_impressions = find_column(df, "impressions")
    col_copy = find_column(df, "copy")
    col_format = find_column(df, "format")
    col_date = find_column(df, "date")
    col_theme = find_column(df, "theme")
    col_full_views = find_column(df, "video_full_views")

    posts = []
    
    for idx, row in df.iterrows():
        reach = extract_metric(row, col_reach, 1)
        reach = 1 if reach == 0 else reach
        
        likes = extract_metric(row, col_likes, 0)
        comments = extract_metric(row, col_comments, 0)
        shares = extract_metric(row, col_shares, 0)
        saves = extract_metric(row, col_saves, 0)
        profile = extract_metric(row, col_profile, 0)
        impressions = extract_metric(row, col_impressions, reach)
        full_views = extract_metric(row, col_full_views, 0)
        
        # Interacciones totales (likes + comments + shares + saves + profile visits)
        interactions = likes + comments + shares + saves + profile
        
        # Engagement rate = (Total Interacciones / Alcance) * 100 (Guardrail Facebook/Instagram)
        er = (interactions / reach) * 100
        
        copy_text = str(row[col_copy]) if col_copy else f"Publicación #{idx+1}"
        post_format = str(row[col_format]) if col_format else "Post"
        post_date = str(row[col_date]) if col_date else "N/A"
        post_theme = str(row[col_theme]) if col_theme else "General"
        
        posts.append({
            "id": idx + 1,
            "copy": copy_text,
            "format": post_format,
            "theme": post_theme,
            "date": post_date,
            "impressions": impressions,
            "reach": reach,
            "likes": likes,
            "comments": comments,
            "shares": shares,
            "saves": saves,
            "profile_visits": profile,
            "interactions": interactions,
            "engagement_rate": er,
            "video_full_views": full_views
        })
        
    posts_df = pd.DataFrame(posts)
    if posts_df.empty:
        return {"summary": {}, "posts": [], "top": [], "bottom": []}
        
    # Calcular consolidados
    total_impressions = int(posts_df["impressions"].sum())
    avg_reach = float(posts_df["reach"].mean())
    total_interactions = int(posts_df["interactions"].sum())
    avg_er = float(posts_df["engagement_rate"].mean())
    
    total_full_views = int(posts_df["video_full_views"].sum())
    full_view_pct = (total_full_views / total_impressions * 100) if total_impressions > 0 else 0.0
    
    # Rankings
    ranked_posts = posts_df.sort_values(by="interactions", ascending=False).to_dict(orient="records")
    top_2 = ranked_posts[:2]
    bottom_2 = ranked_posts[-2:][::-1] if len(ranked_posts) >= 4 else ranked_posts[2:][::-1]
    
    return {
        "summary": {
            "impressions": total_impressions,
            "avg_reach": avg_reach,
            "interactions": total_interactions,
            "engagement_rate": avg_er,
            "video_full_views": total_full_views,
            "full_view_pct": full_view_pct
        },
        "posts": ranked_posts,
        "top": top_2,
        "bottom": bottom_2
    }

def process_linkedin_data(indicators_df: pd.DataFrame, publications_df: pd.DataFrame = None) -> dict:
    """
    Estandariza los contenidos de LinkedIn. Puede procesar ambos DataFrames (hoja diaria y de publicaciones).
    """
    # Guardrail inteligente: Si se sube una sola tabla (CSV o Excel de 1 sola hoja), detectar automáticamente
    # si corresponde a publicaciones detalladas (por contenido) o a indicadores diarios agregados.
    if publications_df is None or publications_df.empty:
        if indicators_df is not None and not indicators_df.empty:
            has_copy = find_column(indicators_df, "copy") is not None
            has_format = find_column(indicators_df, "format") is not None
            if has_copy or has_format:
                publications_df = indicators_df
                indicators_df = None

    # 1. Procesar publicaciones detalladas (si existen)
    posts = []
    if publications_df is not None and not publications_df.empty:
        col_impressions = find_column(publications_df, "impressions")
        col_likes = find_column(publications_df, "likes")
        col_comments = find_column(publications_df, "comments")
        col_shares = find_column(publications_df, "shares")
        col_clicks = find_column(publications_df, "clicks")
        col_copy = find_column(publications_df, "copy")
        col_format = find_column(publications_df, "format")
        col_date = find_column(publications_df, "date")
        col_theme = find_column(publications_df, "theme")
        col_full_views = find_column(publications_df, "video_full_views")
        
        for idx, row in publications_df.iterrows():
            impressions = extract_metric(row, col_impressions, 1)
            impressions = 1 if impressions == 0 else impressions
            
            likes = extract_metric(row, col_likes, 0)
            comments = extract_metric(row, col_comments, 0)
            shares = extract_metric(row, col_shares, 0)
            clicks = extract_metric(row, col_clicks, 0)
            full_views = extract_metric(row, col_full_views, 0)
            
            interactions = likes + comments + shares + clicks
            
            # Engagement rate = (Total Interacciones / Impresiones) * 100 (Guardrail LinkedIn)
            er = (interactions / impressions) * 100
            
            copy_text = str(row[col_copy]) if col_copy else f"Publicación #{idx+1}"
            post_format = str(row[col_format]) if col_format else "Post"
            post_date = str(row[col_date]) if col_date else "N/A"
            post_theme = str(row[col_theme]) if col_theme else "General"
            
            posts.append({
                "id": idx + 1,
                "copy": copy_text,
                "format": post_format,
                "theme": post_theme,
                "date": post_date,
                "impressions": impressions,
                "reach": impressions, # En LinkedIn asumimos reach similar a impresiones a nivel de post si no hay alcance
                "likes": likes,
                "comments": comments,
                "shares": shares,
                "clicks": clicks,
                "profile_visits": 0,
                "interactions": interactions,
                "engagement_rate": er,
                "video_full_views": full_views
            })
            
    posts_df = pd.DataFrame(posts)
    
    # 2. Procesar indicadores diarios (para consolidados generales de tiempo)
    daily_impressions = 0
    daily_clicks = 0
    daily_interactions = 0
    
    if indicators_df is not None and not indicators_df.empty:
        col_ind_impressions = find_column(indicators_df, "impressions")
        col_ind_likes = find_column(indicators_df, "likes")
        col_ind_comments = find_column(indicators_df, "comments")
        col_ind_shares = find_column(indicators_df, "shares")
        col_ind_clicks = find_column(indicators_df, "clicks")
        
        daily_impressions = int(indicators_df[col_ind_impressions].sum()) if col_ind_impressions else 0
        likes = int(indicators_df[col_ind_likes].sum()) if col_ind_likes else 0
        comments = int(indicators_df[col_ind_comments].sum()) if col_ind_comments else 0
        shares = int(indicators_df[col_ind_shares].sum()) if col_ind_shares else 0
        clicks = int(indicators_df[col_ind_clicks].sum()) if col_ind_clicks else 0
        
        daily_clicks = clicks
        daily_interactions = likes + comments + shares + clicks
        
    # Consolidación final
    if not posts_df.empty:
        total_impressions = int(posts_df["impressions"].sum()) if daily_impressions == 0 else daily_impressions
        total_interactions = int(posts_df["interactions"].sum()) if daily_interactions == 0 else daily_interactions
        avg_reach = float(posts_df["impressions"].mean()) # Reach promedio = Impresiones promedio por post
        avg_er = float(posts_df["engagement_rate"].mean())
        total_clicks = int(posts_df["clicks"].sum()) if daily_clicks == 0 else daily_clicks
        total_full_views = int(posts_df["video_full_views"].sum())
        
        ranked_posts = posts_df.sort_values(by="interactions", ascending=False).to_dict(orient="records")
        top_2 = ranked_posts[:2]
        bottom_2 = ranked_posts[-2:][::-1] if len(ranked_posts) >= 4 else ranked_posts[2:][::-1]
    else:
        # Si solo hay data diaria de indicadores
        total_impressions = daily_impressions
        total_interactions = daily_interactions
        avg_reach = 0.0
        avg_er = (daily_interactions / daily_impressions * 100) if daily_impressions > 0 else 0.0
        total_clicks = daily_clicks
        total_full_views = 0
        ranked_posts = []
        top_2 = []
        bottom_2 = []

    ctr = (total_clicks / total_impressions * 100) if total_impressions > 0 else 0.0
    full_view_pct = (total_full_views / total_impressions * 100) if total_impressions > 0 else 0.0
    
    return {
        "summary": {
            "impressions": total_impressions,
            "avg_reach": avg_reach,
            "interactions": total_interactions,
            "engagement_rate": avg_er,
            "clicks": total_clicks,
            "ctr": ctr,
            "video_full_views": total_full_views,
            "full_view_pct": full_view_pct
        },
        "posts": ranked_posts,
        "top": top_2,
        "bottom": bottom_2
    }

def process_tiktok_data(df: pd.DataFrame) -> dict:
    """
    Estandariza los contenidos de TikTok. (Distribución diaria, sin rendimientos individuales por contenido).
    """
    col_views = find_column(df, "impressions")
    col_likes = find_column(df, "likes")
    col_comments = find_column(df, "comments")
    col_shares = find_column(df, "shares")
    col_saves = find_column(df, "saves")
    col_date = find_column(df, "date")
    col_full_views = find_column(df, "video_full_views")
    
    daily_records = []
    
    for idx, row in df.iterrows():
        views = extract_metric(row, col_views, 1)
        views = 1 if views == 0 else views
        
        likes = extract_metric(row, col_likes, 0)
        comments = extract_metric(row, col_comments, 0)
        shares = extract_metric(row, col_shares, 0)
        saves = extract_metric(row, col_saves, 0)
        full_views = extract_metric(row, col_full_views, 0)
        
        # Interacciones totales diarias
        interactions = likes + comments + shares + saves
        
        # Engagement rate diario = (Interacciones / Reproducciones) * 100
        er = (interactions / views) * 100
        
        record_date = str(row[col_date]) if col_date else f"Día {idx+1}"
        
        daily_records.append({
            "id": idx + 1,
            "date": record_date,
            "impressions": views,
            "reach": views,
            "likes": likes,
            "comments": comments,
            "shares": shares,
            "saves": saves,
            "profile_visits": 0,
            "interactions": interactions,
            "engagement_rate": er,
            "video_full_views": full_views,
            "format": "TikTok Video",
            "copy": f"Métricas consolidadas del {record_date}"
        })
        
    records_df = pd.DataFrame(daily_records)
    if records_df.empty:
        return {"summary": {}, "posts": [], "top": [], "bottom": []}
        
    total_views = int(records_df["impressions"].sum())
    total_interactions = int(records_df["interactions"].sum())
    avg_er = float(records_df["engagement_rate"].mean())
    avg_reach = float(records_df["impressions"].mean())
    
    total_full_views = int(records_df["video_full_views"].sum())
    full_view_pct = (total_full_views / total_views * 100) if total_views > 0 else 0.0
    
    # Para TikTok, generamos rankings en base al rendimiento de los días
    ranked_days = records_df.sort_values(by="interactions", ascending=False).to_dict(orient="records")
    top_2 = ranked_days[:2]
    bottom_2 = ranked_days[-2:][::-1] if len(ranked_days) >= 4 else ranked_days[2:][::-1]
    
    return {
        "summary": {
            "impressions": total_views,
            "avg_reach": avg_reach,
            "interactions": total_interactions,
            "engagement_rate": avg_er,
            "video_full_views": total_full_views,
            "full_view_pct": full_view_pct
        },
        "posts": ranked_days,
        "top": top_2,
        "bottom": bottom_2
    }

# ==========================================
# CORRELACIÓN DE KPIS VS DESEMPEÑO (TAREA 3)
# ==========================================

def calculate_kpi_fulfillment(network: str, actual_metrics: dict, target_kpis: dict) -> dict:
    """
    Calcula el cumplimiento de KPIs mensuales con semáforo y porcentajes.
    """
    results = []
    total_fulfillment_sum = 0
    kpi_count = 0
    
    network_targets = target_kpis.get(network.upper(), {})
    
    for category, metrics in network_targets.items():
        for metric_key, target_val in metrics.items():
            if target_val <= 0:
                continue
                
            actual_val = actual_metrics.get(metric_key, 0.0)
            fulfillment = (actual_val / target_val) * 100
            
            # Semáforo
            if fulfillment >= 100:
                status = "cumple"
                status_color = "green"
            elif fulfillment >= 85:
                status = "rango"
                status_color = "yellow"
            else:
                status = "critico"
                status_color = "red"
                
            results.append({
                "category": category,
                "metric": metric_key,
                "target": target_val,
                "actual": actual_val,
                "fulfillment": fulfillment,
                "status": status,
                "color": status_color
            })
            
            total_fulfillment_sum += min(fulfillment, 150.0) # Cap para que supercargas no distorsionen promedio general
            kpi_count += 1
            
    avg_fulfillment = (total_fulfillment_sum / kpi_count) if kpi_count > 0 else 0.0
    
    strongest = [r for r in results if r["fulfillment"] >= 100]
    critical = [r for r in results if r["fulfillment"] < 85]
    
    return {
        "results": results,
        "avg_fulfillment": avg_fulfillment,
        "strongest": strongest,
        "critical": critical
    }

# ==========================================
# GENERADOR DE INSIGHTS AUTOMATIZADO (TAREA 4)
# ==========================================

def generate_automated_insights(network: str, data: dict) -> list:
    """
    Analiza la data estandarizada y genera insights estratégicos y accionables.
    """
    posts = data.get("posts", [])
    summary = data.get("summary", {})
    insights = []
    
    if not posts or not summary:
        return []
        
    df = pd.DataFrame(posts)
    
    # 1. Análisis de Formato
    if "format" in df.columns and len(df["format"].unique()) > 1:
        format_group = df.groupby("format")["interactions"].mean().reset_index()
        best_format = format_group.sort_values(by="interactions", ascending=False).iloc[0]
        worst_format = format_group.sort_values(by="interactions", ascending=True).iloc[0]
        
        # Calcular porcentaje de diferencia
        mean_interactions = df["interactions"].mean()
        if mean_interactions > 0:
            diff_pct = ((best_format["interactions"] - mean_interactions) / mean_interactions) * 100
            
            insights.append({
                "type": "mejor_desempeño",
                "title": f"Eficiencia de Formatos en {network.title()}",
                "insight": f"El formato '{best_format['format']}' lidera en engagement con un promedio de {best_format['interactions']:.1f} interacciones por contenido, superando el promedio general de la red en un {diff_pct:.1f}%.",
                "actionable": f"Duplicar la frecuencia del formato '{best_format['format']}' dentro de la grilla mensual y reducir el uso de '{worst_format['format']}' que genera bajo engagement."
            })
            
    # 2. Análisis de Rendimiento de Video (Reproducciones Completas)
    full_view_pct = summary.get("full_view_pct", 0.0)
    if full_view_pct > 0:
        if full_view_pct < 15.0:
            insights.append({
                "type": "bajo_desempeño",
                "title": "Retención Crítica en Video",
                "insight": f"La tasa de reproducción completa en videos es de apenas {full_view_pct:.1f}%, sugiriendo una pérdida rápida de interés en los primeros 3 segundos.",
                "actionable": "Reestructurar los hooks (ganchos narrativos) al inicio de los videos e incorporar subtítulos dinámicos desde el segundo cero."
            })
        else:
            insights.append({
                "type": "mejor_desempeño",
                "title": "Retención Sobresaliente en Video",
                "insight": f"Una sólida retención del {full_view_pct:.1f}% de reproducción completa demuestra alta relevancia en los formatos audiovisuales publicados.",
                "actionable": "Mantener la estructura de edición actual y ensayar videos de mayor profundidad (15 segundos adicionales) manteniendo el mismo ritmo."
            })
            
    # 3. Análisis de Engagement Rate
    er = summary.get("engagement_rate", 0.0)
    if er > 0:
        if er < 2.0:
            insights.append({
                "type": "bajo_desempeño",
                "title": "Engagement por Debajo del Promedio",
                "insight": f"El Engagement Rate de {er:.2f}% es inferior a la meta estándar del sector (2.5%), indicando que la audiencia ve el contenido pero no interactúa.",
                "actionable": "Introducir llamadas a la acción (CTAs) directas y explícitas como preguntas abiertas en el copy o invitaciones a guardar el post."
            })
        else:
            insights.append({
                "type": "mejor_desempeño",
                "title": "Alta Conexión con la Audiencia",
                "insight": f"Un destacado Engagement Rate de {er:.2f}% ratifica que los pilares temáticos de la red están alineados con los intereses de tu comunidad.",
                "actionable": "Sistematizar los temas más exitosos del mes y crear plantillas tipo serie basadas en estos aprendizajes."
            })
            
    # 4. Análisis Temático (Ejes de Contenido)
    if "theme" in df.columns and len(df["theme"].unique()) > 1:
        theme_group = df.groupby("theme")["interactions"].mean().reset_index()
        best_theme = theme_group.sort_values(by="interactions", ascending=False).iloc[0]
        
        insights.append({
            "type": "tema_exito",
            "title": f"Tema Estrella: {best_theme['theme']}",
            "insight": f"Los contenidos englobados en el pilar temático '{best_theme['theme']}' tienen el mayor promedio de respuesta social ({best_theme['interactions']:.1f} interacciones/post).",
            "actionable": f"Priorizar la creación de piezas relacionadas con '{best_theme['theme']}' en fechas comerciales e hitos estratégicos del mes."
        })
        
    return insights

# ==========================================
# GENERADOR DE ARCHIVOS MUESTRA (MOCK DATA)
# ==========================================

def generate_mock_csv_data() -> dict:
    """
    Genera DataFrames realistas para simular las cargas de archivos de las 4 redes.
    """
    # 1. Facebook Mock
    fb_data = {
        "Fecha": pd.date_range(start="2026-05-01", periods=10, freq="D").strftime("%Y-%m-%d"),
        "Tipo": ["Reel", "Imagen", "Video", "Enlace", "Reel", "Imagen", "Video", "Reel", "Imagen", "Enlace"],
        "Tema": ["Educativo", "Producto", "Testimonial", "Blog", "Educativo", "Detrás de Cámaras", "Testimonial", "Educativo", "Producto", "Blog"],
        "Contenido / Copy": [
            "¿Sabías cómo las IAs revolucionan la analítica de datos en BigQuery? 🚀 #Marketing #FGS",
            "Nuestra nueva oficina en Ciudad de México está lista. ¡Ven a visitarnos! 🏢",
            "Caso de Éxito: Cómo incrementamos un 300% el alcance de nuestro cliente. 📈",
            "Lee nuestro último artículo de blog sobre optimización de redes.",
            "3 herramientas indispensables para organizar tus reportes de KPIs.",
            "El equipo creativo armando la campaña de junio. ¡Súper concentrados! 🔥",
            "Descubre por qué nuestros clientes nos recomiendan. #Testimonio",
            "Estandarizar tus reportes ya no tiene que tomarte 16 horas. ¡Usa nuestra app!",
            "Conoce la nueva actualización de nuestra plataforma interactiva.",
            "Nuevo post: Estrategias avanzadas de pauta digital para 2026."
        ],
        "Personas alcanzadas (Reach)": [12500, 8900, 15400, 6200, 11800, 7500, 14200, 13100, 9200, 5800],
        "Impresiones de la publicación": [14000, 9500, 18000, 7000, 13500, 8100, 16000, 15200, 10200, 6400],
        "Me gusta / Reacciones": [420, 180, 580, 95, 380, 210, 510, 490, 230, 80],
        "Comentarios": [68, 25, 92, 12, 54, 40, 75, 82, 31, 8],
        "Compartidos": [95, 14, 120, 35, 78, 22, 105, 110, 28, 15],
        "Clics en la publicación": [340, 58, 280, 420, 290, 88, 190, 360, 120, 310],
        "Visitas de perfil": [45, 12, 60, 8, 38, 25, 48, 52, 18, 5],
        "Reproducciones completas": [2100, 0, 4800, 0, 1950, 0, 3900, 2800, 0, 0]
    }
    
    # 2. Instagram Mock
    ig_data = {
        "Fecha": pd.date_range(start="2026-05-01", periods=10, freq="D").strftime("%Y-%m-%d"),
        "Formato": ["Reel", "Carrusel", "Post", "Reel", "Carrusel", "Reel", "Post", "Carrusel", "Reel", "Post"],
        "Categoría": ["Educativo", "Detrás de Cámaras", "Producto", "Educativo", "Testimonial", "Educativo", "Producto", "Detrás de Cámaras", "Educativo", "Testimonial"],
        "Caption / Copy": [
            "5 tips rápidos para crear reportes visuales atractivos para tus clientes. 📊✨ #MarketingTip",
            "Un café por la mañana y a diseñar. Así luce nuestro equipo hoy. ☕🎨 #FGSStyle",
            "Lanza tu primera campaña en BigQuery sin morir en el intento. 🚀",
            "¿Engagement bajo? Sigue estos 3 pasos clave ahora mismo. 👇",
            "Lo que dicen de nosotros en el sector financiero. ¡Orgullosos de nuestro equipo! 🌟",
            "La diferencia entre Métricas y KPIs. Guarda este reel para después. 💾",
            "¿Ya conoces nuestro dashboard premium? La demo ya está disponible.",
            "Sesión de fotos para el lanzamiento de campaña de junio. ¿Qué les parece? 😉",
            "Cómo automatizar tus reportes de Sprout Social en un solo clic.",
            "Nos encanta resolver desafíos de datos complejos. ¡Contáctanos!"
        ],
        "Reach (Alcance)": [18200, 12400, 9500, 22100, 14200, 19800, 8800, 13100, 24300, 7500],
        "Impresiones": [21500, 14000, 10800, 26800, 16500, 23000, 9800, 15000, 29000, 8300],
        "Likes": [890, 450, 280, 1210, 680, 990, 240, 520, 1480, 190],
        "Comments": [112, 65, 34, 185, 92, 130, 18, 74, 210, 12],
        "Shares": [74, 28, 12, 145, 88, 110, 9, 31, 230, 5],
        "Saved (Guardados)": [145, 98, 45, 320, 114, 260, 31, 88, 410, 14],
        "Visitas al perfil": [180, 95, 42, 280, 135, 210, 35, 80, 360, 22],
        "Video Full Views": [4500, 0, 0, 7800, 0, 5900, 0, 0, 9200, 0]
    }
    
    # 3. LinkedIn Mock (Genera DataFrame de Indicadores y Publicaciones)
    li_indicators = {
        "Fecha": pd.date_range(start="2026-05-01", periods=10, freq="D").strftime("%Y-%m-%d"),
        "Impresiones": [1200, 1450, 980, 2100, 1600, 1350, 850, 2400, 1900, 1100],
        "Likes / Reacciones": [45, 62, 28, 94, 73, 50, 18, 110, 85, 35],
        "Comentarios": [8, 14, 5, 22, 15, 11, 2, 28, 19, 6],
        "Compartidos": [5, 9, 2, 14, 8, 4, 1, 19, 12, 3],
        "Clics": [75, 110, 52, 180, 130, 95, 41, 210, 160, 65]
    }
    
    li_publications = {
        "Fecha de Publicación": pd.date_range(start="2026-05-01", periods=5, freq="2D").strftime("%Y-%m-%d"),
        "Formato": ["Artículo", "Imagen", "Carrusel", "Artículo", "Imagen"],
        "Eje de Contenido": ["Corporativo", "Talento", "Educativo", "Corporativo", "Educativo"],
        "Texto de la publicación": [
            "Nos complace anunciar la integración exitosa de BigQuery en nuestro ecosistema de reportabilidad corporativa.",
            "Orgullosos de nuestro equipo de ingeniería de datos. ¡Seguimos creciendo y sumando talento de primer nivel!",
            "Estandarización de Datos: El secreto detrás de la toma de decisiones ágiles en marketing digital. 📊",
            "Alianza estratégica con Sprout Social para ofrecer analítica de redes en tiempo real a clientes de toda Latinoamérica.",
            "¿Cómo calcular correctamente el Engagement Rate? Te lo explicamos en este carrusel interactivo."
        ],
        "Impresiones": [3500, 2800, 5400, 4800, 3100],
        "Me gusta": [125, 98, 210, 185, 114],
        "Comentarios": [24, 18, 45, 38, 22],
        "Compartidos": [18, 7, 34, 29, 15],
        "Clics": [310, 140, 490, 410, 280],
        "Video Full Views": [0, 0, 0, 0, 0]
    }
    
    # 4. TikTok Mock (Distribución diaria, sin publicaciones individuales)
    tt_data = {
        "Fecha": pd.date_range(start="2026-05-01", periods=10, freq="D").strftime("%Y-%m-%d"),
        "Visualizaciones de video (Views)": [15400, 22500, 18900, 34200, 27500, 21000, 16800, 41000, 32000, 24500],
        "Me gusta (Likes)": [1850, 3100, 2450, 4900, 3600, 2900, 2100, 6200, 4400, 3200],
        "Comentarios": [140, 285, 195, 480, 310, 240, 185, 610, 410, 290],
        "Compartidos": [95, 180, 120, 390, 220, 150, 98, 510, 330, 210],
        "Guardados (Saves)": [210, 450, 310, 840, 480, 390, 250, 1120, 760, 540],
        "Video Full Views": [2800, 4900, 3800, 9100, 6200, 4400, 3100, 12500, 8800, 5900]
    }
    
    return {
        "facebook": pd.DataFrame(fb_data),
        "instagram": pd.DataFrame(ig_data),
        "linkedin_indicators": pd.DataFrame(li_indicators),
        "linkedin_publications": pd.DataFrame(li_publications),
        "tiktok": pd.DataFrame(tt_data)
    }
