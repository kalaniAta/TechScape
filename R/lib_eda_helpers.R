# ==============================================================================
# TechScape: Shared Parameterized EDA Helper Functions (R/lib_eda_helpers.R)
# ==============================================================================
# Consolidates reusable statistical summary logic for both synthetic and
# empirical real-data pipelines without altering output schemas.
# ==============================================================================

compute_career_distribution <- function(jobs_df) {
  n_jobs <- nrow(jobs_df)
  dist_df <- as.data.frame(table(jobs_df$career_category), stringsAsFactors = FALSE)
  names(dist_df) <- c("Career_Category", "Posting_Count")
  dist_df <- dist_df[order(-dist_df$Posting_Count), ]
  dist_df$Share_Pct <- round((dist_df$Posting_Count / n_jobs) * 100, 2)
  dist_df
}

compute_top_skills <- function(skills_df, n_jobs, top_n = 20) {
  counts <- as.data.frame(table(skills_df$skill_name), stringsAsFactors = FALSE)
  names(counts) <- c("Skill_Name", "Posting_Count")
  counts <- counts[order(-counts$Posting_Count, counts$Skill_Name), ]
  counts$Penetration_Pct <- round((counts$Posting_Count / n_jobs) * 100, 2)
  head(counts, top_n)
}

compute_lkr_salary_summary <- function(jobs_df) {
  lkr <- jobs_df[!is.na(jobs_df$currency) & jobs_df$currency == "LKR" & !is.na(jobs_df$salary_min), ]
  if (nrow(lkr) == 0) {
    return(data.frame(Metric = "Count", Value = 0, stringsAsFactors = FALSE))
  }
  mid <- ifelse(is.na(lkr$salary_max), lkr$salary_min, (lkr$salary_min + lkr$salary_max) / 2)
  data.frame(
    Metric = c("N_Disclosed_LKR", "Min_LKR", "Median_LKR", "Mean_LKR", "Max_LKR"),
    Value = round(c(length(mid), min(mid), median(mid), mean(mid), max(mid)), 2),
    stringsAsFactors = FALSE
  )
}
