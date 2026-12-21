import React from "react";
import { Box } from "@mui/material";
import ContentContainer from "./ContentContainer";
import SideBar from "./SideBar";
import MarketUtilities from "../pages/MarketDashboard/MarketUtilities";

const Page: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  return (
    <Box
      sx={{
        display: "flex",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        backgroundColor: "#0b0e14",
      }}
    >
      <SideBar />
      <ContentContainer>
        <MarketUtilities />
        <Box sx={{ flex: 1, p: { xs: 2, md: 3 }, maxWidth: 1440, width: "100%", mx: "auto" }}>
          {children}
        </Box>
      </ContentContainer>
    </Box>
  );
};

export default Page;
