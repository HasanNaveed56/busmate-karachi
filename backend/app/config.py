from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str                      # required, never hardcoded
    app_env: str = "development"
    app_secret_key: str = ""
    cors_origins: str = "http://localhost:5173"
    admin_api_key: str = ""
    tracker_api_key: str = ""              # shared secret for driver phones / GPS trackers; empty = live GPS ingest is switched off

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

settings = Settings()
