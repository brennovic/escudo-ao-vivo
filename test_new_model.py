
import sys
from pathlib import Path
import numpy as np
import joblib

# Adiciona o backend ao path
BACKEND_DIR = Path(__file__).resolve().parent / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from analyzers.tabular_detector import TabularDetector

def test_model_loading():
    print("--- Teste de Carregamento do Novo Modelo ---")
    
    # Força o caminho do modelo no singleton
    model_path = BACKEND_DIR / "models" / "model_calibrated.joblib"
    detector = TabularDetector.get_instance(model_path)
    
    # Tenta carregar
    artifact = detector.load_model()
    
    if artifact is None:
        print(f"ERRO: Não foi possível carregar o modelo em {model_path}")
        return False
        
    print(f"Modelo carregado com sucesso!")
    print(f"Versão: {artifact.get('version')}")
    print(f"Número de features: {len(artifact.get('feature_names', []))}")
    print(f"Thresholds: {artifact.get('thresholds')}")
    print(f"Métricas: {artifact.get('metrics_summary')}")
    
    # Teste de predição fake
    # Criar um dicionário de features com zeros para as 64 features (ou o que estiver no modelo)
    feature_names = artifact.get('feature_names', [])
    dummy_features = {name: 0.0 for name in feature_names}
    
    try:
        prob, reasons, thresholds = detector.predict_frame(dummy_features)
        print(f"\nTeste de predição (input zeros):")
        print(f"Probabilidade: {prob}")
        print(f"Razões: {reasons}")
        print(f"Thresholds aplicados: {thresholds}")
        print("\n✅ Sucesso: O modelo é compatível com o código de inferência.")
        return True
    except Exception as e:
        print(f"\n❌ ERRO na predição: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    test_model_loading()
